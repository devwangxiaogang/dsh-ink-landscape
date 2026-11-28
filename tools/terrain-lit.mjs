/**
 * 石分三面：用 DEM 的坡向给山体刻出阴阳向背。
 *
 * 为什么值得做：当前画稿的山体是「均匀单色 + 上下渐变」，
 * 只有明暗过渡，没有体积。中国画解决这件事的办法是「石分三面」——
 * 一块石头分向阳面、背阴面、侧面，靠墨色层次把它立起来。
 *
 * 手绘能给出轮廓，但给不出「哪一侧该暗」—— 那取决于真实坡向。
 * 所以这里：轮廓用手绘，阴阳由 DEM 决定。这是真实数据真正该用的地方，
 * 而不是替换轮廓（试过，画意会掉）。
 *
 *   node tools/terrain-lit.mjs --layer mid --preset taihang
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const TILE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
const CACHE = '.terrain-cache'

const args = process.argv.slice(2)
const flag = (n, d) => {
  const at = args.indexOf(`--${n}`)
  return at < 0 ? d : args[at + 1]
}
const num = (n, d) => {
  const v = Number(flag(n, NaN))
  return Number.isFinite(v) ? v : d
}

const LAYER = flag('layer', 'mid')
const PRESET = flag('preset', 'taihang')

const PRESETS = {
  taihang: { lat: 36.75, lon: 113.2, span: 0.9, zoom: 11 },
  fuchun: { lat: 29.75, lon: 119.55, span: 0.9, zoom: 11 },
  huangshan: { lat: 30.25, lon: 118.15, span: 0.9, zoom: 11 },
}
const LAYER_LAT = { near: -0.16, mid: 0, far: 0.22 }

/* --------------------------------------------------------------- PNG ---- */

function decodePng(buf) {
  let at = 8
  let w = 0
  let h = 0
  let ct = 0
  const idat = []
  while (at < buf.length) {
    const len = buf.readUInt32BE(at)
    const t = buf.toString('ascii', at + 4, at + 8)
    const d = buf.subarray(at + 8, at + 8 + len)
    if (t === 'IHDR') {
      w = d.readUInt32BE(0)
      h = d.readUInt32BE(4)
      ct = d[9]
    } else if (t === 'IDAT') idat.push(d)
    else if (t === 'IEND') break
    at += 12 + len
  }
  const ch = ct === 6 ? 4 : 3
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * ch
  const out = Buffer.alloc(h * stride)
  let prev = Buffer.alloc(stride)
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)]
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride))
    for (let x = 0; x < stride; x += 1) {
      const a = x >= ch ? row[x - ch] : 0
      const b = prev[x]
      const c = x >= ch ? prev[x - ch] : 0
      let add = 0
      if (f === 1) add = a
      else if (f === 2) add = b
      else if (f === 3) add = (a + b) >> 1
      else if (f === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      row[x] = (row[x] + add) & 0xff
    }
    row.copy(out, y * stride)
    prev = row
  }
  return { w, h, ch, pixels: out }
}

const lonToTile = (lon, z) => ((lon + 180) / 360) * 2 ** z
const latToTile = (lat, z) => {
  const rad = (lat * Math.PI) / 180
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z
}

async function tileBuf(z, x, y) {
  const p = `${CACHE}/${z}/${x}/${y}.png`
  if (existsSync(p)) return readFileSync(p)
  for (let k = 0; k < 4; k += 1) {
    try {
      const r = await fetch(`${TILE}/${z}/${x}/${y}.png`)
      if (!r.ok) throw new Error('http ' + r.status)
      const b = Buffer.from(await r.arrayBuffer())
      mkdirSync(`${CACHE}/${z}/${x}`, { recursive: true })
      writeFileSync(p, b)
      return b
    } catch (e) {
      if (k === 3) throw e
      await new Promise((r) => setTimeout(r, 700 * (k + 1)))
    }
  }
}

async function dem(lat, lon, span, zoom) {
  const x0 = Math.floor(lonToTile(lon, zoom))
  const x1 = Math.floor(lonToTile(lon + span, zoom))
  const y0 = Math.floor(latToTile(lat + span, zoom))
  const y1 = Math.floor(latToTile(lat, zoom))
  const cols = x1 - x0 + 1
  const rows = y1 - y0 + 1
  const W = cols * 256
  const H = rows * 256
  const field = new Float32Array(W * H)
  for (let ty = 0; ty < rows; ty += 1) {
    for (let tx = 0; tx < cols; tx += 1) {
      const png = decodePng(await tileBuf(zoom, x0 + tx, y0 + ty))
      for (let y = 0; y < 256; y += 1) {
        for (let x = 0; x < 256; x += 1) {
          const at = (y * 256 + x) * png.ch
          field[(ty * 256 + y) * W + (tx * 256 + x)] =
            png.pixels[at] * 256 + png.pixels[at + 1] + png.pixels[at + 2] / 256 - 32768
        }
      }
    }
  }
  return { field, W, H }
}

/* ------------------------------------------------------------ 主流程 ---- */

const base = PRESETS[PRESET]
const cfg = { ...base, lat: +(base.lat + (LAYER_LAT[LAYER] ?? 0)).toFixed(3) }
console.log(`取景 ${cfg.lat}N ${cfg.lon}E（${LAYER}）`)

const { field, W, H } = await dem(cfg.lat, cfg.lon, cfg.span, cfg.zoom)

/**
 * 逐列的「向阳/背阴」倾向。
 *
 * 计算每一列在整条剖面带内的平均东西向梯度 gx：
 *   gx > 0 表示向东升高 → 西侧坡面朝东，即背对西来光 → 背阴
 * 中国画的受光习惯是「光从左来」（与写字的手势一致），所以左侧为阳。
 *
 * 输出归一化到 [0,1]：0 = 全背阴，1 = 全向阳。
 */
const BAND = num('band', 0.5)
const rows = Math.max(4, Math.round((BAND / cfg.span) * H))
const cols = W
const tilt = new Float32Array(cols)
for (let x = 0; x < cols; x += 1) {
  let sum = 0
  let n = 0
  for (let y = 1; y < rows - 1; y += 2) {
    const i = y * W + x
    const gx = field[i + 1] - field[i - 1]
    sum += gx
    n += 1
  }
  tilt[x] = n > 0 ? sum / n : 0
}

// 大尺度平滑：光影是低频的，不要逐列抖动
const RAD = Math.max(4, Math.round(cols / 60))
const smoothed = new Float32Array(cols)
for (let x = 0; x < cols; x += 1) {
  let s = 0
  let n = 0
  for (let k = -RAD; k <= RAD; k += 1) {
    const j = x + k
    if (j < 0 || j >= cols) continue
    s += tilt[j]
    n += 1
  }
  smoothed[x] = s / n
}

let mn = Infinity
let mx = -Infinity
for (const v of smoothed) {
  if (v < mn) mn = v
  if (v > mx) mx = v
}
const span2 = mx - mn || 1
const lit = Array.from(smoothed, (v) => (v - mn) / span2)

// 输出一条「阴阳分界」折线：每列给一个 0..1 的明度权重
const samples = num('samples', 96)
const out = []
for (let k = 0; k < samples; k += 1) {
  const t = k / (samples - 1)
  const x = Math.min(cols - 1, Math.round(t * (cols - 1)))
  out.push([+t.toFixed(4), +lit[x].toFixed(3)])
}

const payload = {
  layer: LAYER,
  preset: PRESET,
  at: cfg,
  source: 'terrarium/open-data (AWS elevation-tiles-prod)',
  method: 'per-column east-west gradient → light/shade weight along the ridge',
  note: '1 = 向阳（留白），0 = 背阴（积墨）；用于在盘景里刻「石分三面」',
  band: BAND,
  samples: out.length,
  lit: out,
}

const file = `.shots/terrain/lit-${LAYER}.json`
mkdirSync('.shots/terrain', { recursive: true })
writeFileSync(file, `${JSON.stringify(payload, null, 1)}\n`)

// 打印成 SVG 可用的 polyline points（x 0..1 映射到 1600）
const xMax = num('width', 1600)
const pts = out.map(([t, v]) => `${(t * xMax).toFixed(1)},${(1 - v).toFixed(3)}`).join(' ')
console.log(`wrote ${file}  ${out.length} 采样`)
console.log(`明度曲线（x, 1-lit）前 12 点: ${pts.split(' ').slice(0, 12).join(' ')}`)
console.log(`向阳/背阴 分界范围: ${mn.toFixed(1)} … ${mx.toFixed(1)}`)
