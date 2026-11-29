/**
 * 从真实高程数据里取山脊线与皴法笔触，供 art/scene.svg 使用。
 *
 *   node tools/terrain-ridge.mjs probe --preset taihang
 *   node tools/terrain-ridge.mjs layers --preset taihang
 *   node tools/terrain-ridge.mjs ridge --preset taihang --layer mid --out art/terrain/mid.json
 *   node tools/terrain-ridge.mjs cun   --preset taihang --layer near --out art/terrain/cun-near.json
 *
 * 为什么这么做：手写贝塞尔画出的山，峰谷节奏是「均匀抖动」，看久了像波纹；
 * 真实山脉是构造抬升 + 侵蚀的结果 —— 主峰高、次峰低、鞍部宽窄不一，还有
 * 断层造成的直壁。把轮廓直接从高程数据里取出来，这笔「不均匀」不用编。
 *
 * 数据源：AWS Open Data 的 Terrarium 编码瓦片（s3 elevation-tiles-prod），
 * 免 key、公有领域，编码方式 h = R*256 + G + B/256 - 32768（米）。
 *
 * 取法（对应中国画的「三远」）：
 *   视线沿纬度方向 → 每一列在其南北 `band` 度带内取最高点，得到正投影山脊。
 *   这等于「从南往北看」的天际线：远处峰峦会自然叠在近处山脊之后。
 *   三层山取自同一片山地的不同取景带 —— 它们是同一座山的远近，不是三处拼贴。
 */
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { inflateSync } from 'node:zlib'

const TILE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * 三处取景。选定后 `--preset` 即可，坐标随仓库提交，任何人能重跑复现。
 * - taihang   北派：大块面、直壁断崖，最贴斧劈皴的气质
 * - fuchun    南派：丘陵连绵、起伏温润，披麻皴
 * - huangshan 奇峰云海：峰体陡峭、谷深
 */
export const PRESETS = {
  taihang: {
    label: '太行',
    note: '北派 · 直壁断崖 · 斧劈皴',
    lat: 36.53,
    lon: 113.4,
    layers: {
      near: { span: 0.34, band: 0.1, zoom: 11, lat: 36.46, lon: 113.28, points: 14, yTop: 470, cun: 620 },
      mid: { span: 0.55, band: 0.16, zoom: 11, lat: 36.5, lon: 113.36, points: 15, yTop: 352, cun: 420 },
      far: { span: 0.9, band: 0.24, zoom: 11, lat: 36.55, lon: 113.44, points: 12, yTop: 300, cun: 0 },
    },
  },
  fuchun: {
    label: '富春',
    note: '南派 · 丘陵连绵 · 披麻皴',
    lat: 29.75,
    lon: 119.55,
    layers: {
      near: { span: 0.34, band: 0.1, zoom: 11, lat: 29.7, lon: 119.44, points: 12, yTop: 560, cun: 520 },
      mid: { span: 0.55, band: 0.16, zoom: 11, lat: 29.74, lon: 119.5, points: 13, yTop: 430, cun: 360 },
      far: { span: 0.9, band: 0.24, zoom: 11, lat: 29.78, lon: 119.58, points: 11, yTop: 380, cun: 0 },
    },
  },
  huangshan: {
    label: '黄山',
    note: '奇峰 · 云海 · 峰体陡峭',
    lat: 30.25,
    lon: 118.15,
    layers: {
      near: { span: 0.34, band: 0.1, zoom: 11, lat: 30.18, lon: 118.04, points: 14, yTop: 430, cun: 700 },
      mid: { span: 0.55, band: 0.16, zoom: 11, lat: 30.24, lon: 118.1, points: 15, yTop: 330, cun: 460 },
      far: { span: 0.9, band: 0.24, zoom: 11, lat: 30.28, lon: 118.2, points: 12, yTop: 280, cun: 0 },
    },
  },
}

/* ------------------------------------------------------------ PNG 解码 ---- */

/** 只支持 8-bit RGB/RGBA、非隔行 PNG —— Terrarium 瓦片就是这个规格。 */
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a png')
  let at = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  const idat = []
  while (at < buf.length) {
    const len = buf.readUInt32BE(at)
    const type = buf.toString('ascii', at + 4, at + 8)
    const data = buf.subarray(at + 8, at + 8 + len)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
      if (data[12] !== 0) throw new Error('interlaced png unsupported')
    } else if (type === 'IDAT') {
      idat.push(data)
    } else if (type === 'IEND') break
    at += 12 + len
  }
  if (bitDepth !== 8) throw new Error(`bit depth ${bitDepth} unsupported`)
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0
  if (channels === 0) throw new Error(`color type ${colorType} unsupported`)

  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const out = Buffer.alloc(height * stride)
  let prev = Buffer.alloc(stride)
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]
    const row = Buffer.from(
      raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride),
    )
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? row[x - channels] : 0
      const b = prev[x]
      const c = x >= channels ? prev[x - channels] : 0
      let add = 0
      if (filter === 1) add = a
      else if (filter === 2) add = b
      else if (filter === 3) add = (a + b) >> 1
      else if (filter === 4) {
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
  return { width, height, channels, pixels: out }
}

/* --------------------------------------------------------------- 瓦片 ---- */

const lonToTile = (lon, z) => ((lon + 180) / 360) * 2 ** z
const latToTile = (lat, z) => {
  const rad = (lat * Math.PI) / 180
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z
}

/**
 * 瓦片磁盘缓存：在 `.terrain-cache/` 下按 z/x/y 存原图。
 *
 * 调平滑半径、点数这些参数时要反复跑，而 DEM 是不变的事实 —— 缓存让
 * 「改一个参数、看一次结果」从七分钟缩到几秒。缓存目录已进 .gitignore。
 */
const CACHE_DIR = '.terrain-cache'

async function fetchTile(z, x, y) {
  const url = `${TILE}/${z}/${x}/${y}.png`
  const cached = `${CACHE_DIR}/${z}/${x}/${y}.png`
  try {
    return readFileSync(cached)
  } catch {
    /* 未缓存 */
  }
  let last
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { accept: 'image/png' } })
      if (!res.ok) throw new Error(`http ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      try {
        mkdirSync(`${CACHE_DIR}/${z}/${x}`, { recursive: true })
        writeFileSync(cached, buf)
      } catch {
        /* 缓存写不进去不影响主流程 */
      }
      return buf
    } catch (err) {
      last = err
      await sleep(700 * (attempt + 1))
    }
  }
  throw new Error(`${url}: ${last.message}`)
}

/** 把 [lon, lon+span] × [lat, lat+span] 覆盖的瓦片拼成高程场（米）。 */
/**
 * 加载高程场。
 *
 * 关键：纵向跨度用 `depth`（默认取 span 的两倍），而不是 span 本身。
 *
 * 早先纵向也用 span，于是「从南往北看」的方式变成：只加载一个 span×span
 * 的方块，山脊恰好落在方块北边缘、也就是画面之外；取景纬度稍一变动，
 * 山脊就整个跑掉（表现为 relief 从 1700m 暴跌到 400m）。
 * 纵向留出余量之后，山脊才稳定落在带内，band 才有「向下取景」的余地。
 */
async function loadElevation({ lat, lon, span, zoom, depth }) {
  const north = lat + (depth ?? span * 2)
  const x0 = Math.floor(lonToTile(lon, zoom))
  const x1 = Math.floor(lonToTile(lon + span, zoom))
  const y0 = Math.floor(latToTile(north, zoom))
  const y1 = Math.floor(latToTile(lat, zoom))
  const cols = x1 - x0 + 1
  const rows = y1 - y0 + 1
  const width = cols * 256
  const height = rows * 256
  const field = new Float32Array(width * height)
  for (let ty = 0; ty < rows; ty += 1) {
    for (let tx = 0; tx < cols; tx += 1) {
      const png = decodePng(await fetchTile(zoom, x0 + tx, y0 + ty))
      const { pixels, channels } = png
      for (let y = 0; y < 256; y += 1) {
        for (let x = 0; x < 256; x += 1) {
          const at = (y * 256 + x) * channels
          field[(ty * 256 + y) * width + (tx * 256 + x)] =
            pixels[at] * 256 + pixels[at + 1] + pixels[at + 2] / 256 - 32768
        }
      }
    }
  }
  return { field, width, height, zoom, x0, y0, tiles: cols * rows }
}

/* ----------------------------------------------------------- 山脊提取 ---- */

const smooth = (values, radius) => {
  const out = new Float32Array(values.length)
  for (let i = 0; i < values.length; i += 1) {
    let sum = 0
    let n = 0
    for (let k = -radius; k <= radius; k += 1) {
      const j = i + k
      if (j < 0 || j >= values.length) continue
      sum += values[j]
      n += 1
    }
    out[i] = sum / n
  }
  return out
}

/** 每列在 `band` 度带内取最高点 = 从南往北看的天际线。 */
/**
 * 每列在「指定纬度带」内取最高点 = 从南往北看的天际线。
 *
 * 关键：band 要从**南边缘**（视野所站的位置）往北取，而不是从北边缘往南取。
 *
 * 早先固定从 row 0（加载区域的北缘）开始扫 bandRows 行，等于每次都去看画面
 * 之外更北的一段 —— 取景纬度再怎么调，山脊都不在画面里。
 * 更糟的是当 band ≥ 加载深度时，bandRows 会超出 height，于是「扫全部行」，
 * 每列都取到那一列的全局最高点，画出来就是一块平顶的馒头（台地化）。
 * 南边缘才是「站在这里往北看」，包络必须从那里起算。
 */
function skyline({ field, width, height }, bandRows) {
  const line = new Float32Array(width)
  const from = Math.max(0, height - bandRows) // 南边缘
  for (let x = 0; x < width; x += 1) {
    let peak = -Infinity
    for (let y = from; y < height; y += 1) {
      const v = field[y * width + x]
      if (v > peak) peak = v
    }
    line[x] = peak
  }
  return line
}

/** 按弧长等距重采样；点数固定，SVG 体积才与手写画稿同量级。 */
function resample(line, count) {
  const n = line.length
  const cum = [0]
  for (let i = 1; i < n; i += 1) cum.push(cum[i - 1] + Math.abs(line[i] - line[i - 1]) + 1)
  const total = cum[n - 1]
  const out = []
  for (let k = 0; k < count; k += 1) {
    const target = (total * k) / (count - 1)
    let i = 1
    while (i < n - 1 && cum[i] < target) i += 1
    const t = (target - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)
    out.push([(i - 1 + t) / (n - 1), line[i - 1] + (line[i] - line[i - 1]) * t])
  }
  return out
}

/** Catmull-Rom → 三次贝塞尔，与手写画稿同一种路径语法。 */
function toBezierPath(points) {
  if (points.length < 2) return ''
  const parts = [`M ${points[0][0]} ${points[0][1]}`]
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    parts.push(`C ${c1x} ${c1y} ${c2x} ${c2y} ${p2[0]} ${p2[1]}`)
  }
  return parts.join(' ')
}

/* ----------------------------------------------------------- 皴法笔触 ---- */

/** 确定性 PRNG：同一颗种子每次生成的笔触一致，重烘焙不会「换一片山」。 */
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 沿坡向排笔。
 *
 * 斧劈皴画的是陡崖的块面转折 —— 笔触方向本来就该等于坡面的最速下降方向。
 * 所以这里不撒随机点，而是按梯度取样：只在高程与坡度都够的带里落笔，
 * 方向取 atan2(gy, gx) + π/2（等高线的法向），长度随坡度增大。
 *
 * @param field - 高程场
 * @param density - 采样步长反比；1 为基准，越大越疏
 */
function cunStrokes({ field, width, height }, opts) {
  const {
    step = 7,
    density = 0.25,
    minElev = 700,
    minSlope = 0.9,
    width: canvasWidth = 1600,
    yBase = 944,
    yTop = 352,
    elevMin,
    elevMax,
    seed = 0x5a17,
  } = opts
  const rand = mulberry32(seed)
  const all = []
  const at = (x, y) =>
    field[
      Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))
    ]
  const range = elevMax - elevMin || 1

  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      const h = at(x, y)
      if (h < minElev) continue
      const gx = (at(x + step, y) - at(x - step, y)) / (2 * step)
      const gy = (at(x, y + step) - at(x, y - step)) / (2 * step)
      const slope = Math.hypot(gx, gy)
      if (slope < minSlope) continue

      // 画布坐标：横向铺满 1600，纵向按高程映射到 [yTop, yBase)。
      const px = (x / width) * canvasWidth
      const py = yBase - ((h - elevMin) / range) * (yBase - yTop)
      const ang = Math.atan2(gy, gx) + Math.PI / 2
      const len = 9 + Math.min(26, slope * 6) * rand()
      const jx = px + (rand() - 0.5) * step * 1.4
      const jy = py + (rand() - 0.5) * step * 1.4
      all.push([
        +jx.toFixed(1),
        +jy.toFixed(1),
        +(jx + Math.cos(ang) * len).toFixed(1),
        +(jy + Math.sin(ang) * len).toFixed(1),
        +(0.8 + Math.min(1.8, slope * 0.3)).toFixed(2), // 粗细
        +(0.22 + Math.min(0.46, slope * 0.1)).toFixed(2), // 浓淡
      ])
    }
  }
  // 均匀抽稀：笔数由 `--count` 决定，而不是让步长去猜。
  // 均匀抽取（而非前缀截断）保证整幅山体都有笔，不会半边密半边空。
  const target = Math.max(0, Math.round(opts.count ?? all.length))
  if (target === 0 || all.length <= target) return all
  const out = []
  for (let k = 0; k < target; k += 1) out.push(all[Math.floor((k * all.length) / target)])
  return out
}

/* ---------------------------------------------------------------- CLI ---- */

const args = process.argv.slice(2)
const cmd = args[0] ?? 'help'
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? fallback : args[at + 1]
}
const num = (name, fallback) => {
  const v = Number(flag(name, NaN))
  return Number.isFinite(v) ? v : fallback
}

if (cmd === 'help' || cmd === '--help') {
  console.log(`用法：
  node tools/terrain-ridge.mjs probe  --preset <taihang|fuchun|huangshan>
  node tools/terrain-ridge.mjs layers --preset taihang [--outDir art/terrain]
  node tools/terrain-ridge.mjs ridge  --preset taihang --layer mid [--out file.json]
  node tools/terrain-ridge.mjs cun    --preset taihang --layer near [--out file.json]

参数：--points 点数 --width 画布宽 --yBase 山脚 --yTop 峰顶
      --density 皴法密度(0-1) --minElev --minSlope`)
  process.exit(0)
}

const presetName = flag('preset', 'taihang')
const preset = PRESETS[presetName]
if (!preset && cmd !== 'help') {
  console.error(`unknown preset: ${presetName}（可选 ${Object.keys(PRESETS).join(' / ')}）`)
  process.exit(2)
}

if (cmd === 'probe') {
  const layer = flag('layer', 'mid')
  const base = preset.layers[layer]
  // 允许临时覆盖取景参数：找「横纵比合适」的窗口时要反复试，不该改文件。
  const cfg = {
    ...base,
    span: num('span', base.span),
    zoom: num('zoom', base.zoom),
    lat: num('lat', base.lat),
    lon: num('lon', base.lon),
  }
  const dem = await loadElevation(cfg)
  let min = Infinity
  let max = -Infinity
  for (const v of dem.field) {
    if (v < min) min = v
    if (v > max) max = v
  }
  // 横纵比：真实地形压进画幅前必须先知道它有多「扁」。
  // 0.9° 经度在 36°N 约 81km，relief 1500m → 54:1，画出来必然是一条平线。
  // 山水画看起来舒服的比例约 8–15:1，所以取景跨度要收到 0.15°–0.25°。
  const km = cfg.span * 111.32 * Math.cos((cfg.lat * Math.PI) / 180)
  const aspect = (km * 1000) / Math.max(1, max - min)
  console.log(
    JSON.stringify(
      {
        preset: presetName,
        label: preset.label,
        layer,
        at: { lat: cfg.lat, lon: cfg.lon, span: cfg.span, zoom: cfg.zoom },
        grid: `${dem.width}×${dem.height}`,
        tiles: dem.tiles,
        elevation: { min: Math.round(min), max: Math.round(max) },
        relief: Math.round(max - min),
        spanKm: Math.round(km),
        aspect: `${aspect.toFixed(0)}:1`,
        aspectHint:
          aspect > 20
            ? '太扁：画出来会是一条平线，把 --span 收到 0.15–0.25'
            : aspect < 6
              ? '太陡：像尖刺，跨度过窄'
              : '合适（山水画约 8–15:1）',
        verdict: max - min < 400 ? '起伏太平缓，换坐标或降 zoom' : '有山可取',
      },
      null,
      2,
    ),
  )
  process.exit(0)
}

/** 生成一层：山脊路径 + （可选）皴法笔触。 */
async function buildLayer(name) {
  const base = preset.layers[name]
  if (!base) throw new Error(`preset ${presetName} 没有层 ${name}`)
  // 取景参数允许命令行覆盖 —— 找峰体时要反复挪坐标，不该改文件。
  const cfg = {
    ...base,
    span: num('span', base.span),
    zoom: num('zoom', base.zoom),
    lat: num('lat', base.lat),
    lon: num('lon', base.lon),
    band: num('band', base.band),
    yTop: num('yTop', base.yTop),
  }
  const canvasWidth = num('width', 1600)
  const yBase = num('yBase', 944)
  const dem = await loadElevation(cfg)

  // 加载深度是 span 的两倍，所以换算 band 时要按实际深度算，不能按 span。
  const bandRows = Math.max(2, Math.round((cfg.band / (cfg.depth ?? cfg.span * 2)) * dem.height))
  const raw = skyline(dem, bandRows)
  /**
   * 平滑半径按画幅走，而不是固定 3。
   *
   * 这是本次最关键的一处：DEM 一列一个采样，1600 px 的画布对应上千列，
   * 里面装着几十条山脊的起伏。固定小半径等于「把每条山脊都画出来」——
   * 出来是一排锯齿小尖。中国画恰恰相反，是**选峰**：三五座主峰、宽鞍部，
   * 其余一律并入山体。半径 ≈ 宽度/45 正好把 30 m 网格的碎起伏抹平，
   * 只留下构造尺度的大形。
   */
  const radius = Math.max(2, Math.round(dem.width / num('smoothDiv', 45)))
  const softened = smooth(smooth(raw, radius), radius)
  const picked = resample(softened, num('points', cfg.points))

  let min = Infinity
  let max = -Infinity
  for (const [, v] of picked) {
    if (v < min) min = v
    if (v > max) max = v
  }
  const range = max - min || 1
  const coords = picked.map(([t, v]) => [
    +(t * canvasWidth).toFixed(1),
    +(yBase - ((v - min) / range) * (yBase - cfg.yTop)).toFixed(1),
  ])

  const layer = {
    preset: presetName,
    label: preset.label,
    note: preset.note,
    source: 'terrarium/open-data (AWS elevation-tiles-prod)',
    at: { lat: cfg.lat, lon: cfg.lon, span: cfg.span, band: cfg.band, zoom: cfg.zoom },
    grid: `${dem.width}×${dem.height}`,
    elevation: { min: Math.round(min), max: Math.round(max), relief: Math.round(max - min) },
    canvas: { width: canvasWidth, yBase, yTop: cfg.yTop },
    points: coords.length,
    coords,
    d: `${toBezierPath(coords)} L ${canvasWidth} ${yBase} L 0 ${yBase} Z`,
  }

  // 皴法：只有该层配了密度才生成（远山不画皴，只剩剪影）。
  const density = num('count', cfg.cun ?? 0)
  if (density > 0) {
    const strokes = cunStrokes(dem, {
      step: num('step', 5),
      count: density,
      minElev: num('minElev', Math.round(min + range * 0.25)),
      minSlope: num('minSlope', 0.9),
      width: canvasWidth,
      yBase,
      yTop: cfg.yTop,
      elevMin: min,
      elevMax: max,
      seed: 0x5a17,
    })
    layer.cun = strokes
    layer.cunText = strokes
      .map(
        ([x1, y1, x2, y2, w, o]) =>
          `M ${x1} ${y1} L ${x2} ${y2}`,
      )
      .join(' ')
    layer.cunMeta = { count: strokes.length, density, step: num('step', 7) }
  }

  return layer
}

if (cmd === 'ridge') {
  const name = flag('layer', 'mid')
  const layer = await buildLayer(name)
  const out = flag('out', null)
  if (out) {
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, `${JSON.stringify(layer, null, 1)}\n`)
    console.log(
      `wrote ${out}  ${preset.label}/${name}  relief=${layer.elevation.relief}m  points=${layer.points}  d=${layer.d.length}B` +
        (layer.cun ? `  cun=${layer.cunMeta.count}` : ''),
    )
  } else {
    console.log(JSON.stringify({ ...layer, coords: undefined }, null, 2))
  }
  process.exit(0)
}

if (cmd === 'layers') {
  const outDir = flag('outDir', 'art/terrain')
  mkdirSync(outDir, { recursive: true })
  for (const name of ['near', 'mid', 'far']) {
    const layer = await buildLayer(name)
    const file = `${outDir}/${name}.json`
    writeFileSync(file, `${JSON.stringify(layer, null, 1)}\n`)
    console.log(
      `wrote ${file}  ${preset.label}/${name}  relief=${layer.elevation.relief}m  points=${layer.points}` +
        (layer.cun ? `  cun=${layer.cunMeta.count}` : '  cun=0'),
    )
  }
  process.exit(0)
}

console.error(`unknown command: ${cmd}`)
process.exit(2)
