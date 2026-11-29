#!/usr/bin/env node
/**
 * 由 art/song/spec.mjs 生成 art/scene.svg（《溪山清晓》）。
 *
 *   node tools/gen-song-scene.mjs
 *   node tools/gen-song-scene.mjs --print   只打印统计，不写盘
 *
 * 为什么用生成器而不是手写 SVG：
 *   这张画要的是「笔触」——数百根长短不一的皴线、苔点、松针。
 *   手写会变成复制粘贴，节奏均匀；生成器用固定种子抖动，
 *   同样的结构每次得到同一张画，又能改一处参数整片重来。
 *
 * 结构与 tools/view-render.mjs、tools/bake-art.mjs 的契约：
 *   - 组 id：ink-range-far / ink-range-mid / ink-range-mid-left /
 *            ink-bank-left / ink-bank-near / ink-sun-disc / ink-boat / ink-hush
 *   - 云气与雾带写 var(--ink-cloud-*, 数字) / var(--ink-hush-*, 数字)，
 *     取景时 view-render 会把默认值乘上 view.mist；
 *   - shade 渐变 id 固定为 ink-gShade / ink-gShadeNear，
 *     取景时 view-render 会按 view.shade 缩放 stop-opacity；
 *   - 其余颜色全走 art/scene.css 的 --ink-* 变量，8 套天象共用一张画稿。
 *
 * 不画的东西：题字、印章（运行时 DOM，见 lib/client.js 的 colophon），
 * 雨雪动画（运行时 .ink-wx 图层），颗粒（烘焙时叠 GRAIN）。
 */

import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SPEC } from '../art/song/spec.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const OUT = resolve(root, 'art/scene.svg')

const W = SPEC.canvas.width
const H = SPEC.canvas.height
const S = SPEC

/* ------------------------------------------------------------------ *
 * 工具
 * ------------------------------------------------------------------ */

const num = (n) => Math.round(n * 10) / 10
const lerp = (a, b, t) => a + (b - a) * t

/** 固定种子伪随机：mulberry32。 */
function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cssVar = (name, fallback) =>
  fallback === undefined ? `var(--ink-${name})` : `var(--ink-${name},${fallback})`

const C = {
  line: cssVar('line'),
  far: cssVar('far'),
  mid: cssVar('mid'),
  near: cssVar('near'),
  mist: cssVar('mist'),
  water: cssVar('water'),
  sun: cssVar('sun'),
  shade: cssVar('shade'),
  ochre: cssVar('ochre'),
  indigo: cssVar('indigo'),
  moss: cssVar('moss'),
  snow: cssVar('snow'),
  silk: cssVar('silk'),
  silk2: cssVar('silk-2'),
}

/** Catmull-Rom → 三次贝塞尔。tension 越小越贴折线，山石更有棱角。 */
function smoothPath(points, tension = 0.55) {
  if (!points.length) return ''
  let d = `M ${num(points[0][0])} ${num(points[0][1])}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1[0] + ((p2[0] - p0[0]) * tension) / 6
    const c1y = p1[1] + ((p2[1] - p0[1]) * tension) / 6
    const c2x = p2[0] - ((p3[0] - p1[0]) * tension) / 6
    const c2y = p2[1] - ((p3[1] - p1[1]) * tension) / 6
    d += ` C ${num(c1x)} ${num(c1y)} ${num(c2x)} ${num(c2y)} ${num(p2[0])} ${num(p2[1])}`
  }
  return d
}

/** 折线：崖壁要的是断口，不要圆滑。 */
function angularPath(points) {
  return points.map((p, i) => `${i ? 'L' : 'M'} ${num(p[0])} ${num(p[1])}`).join(' ')
}

/** 山脊线向下封口成面。左右各多出 40，避免 viewBox 收边露白。 */
function closedPath(points, base) {
  return `${smoothPath(points)} L ${W + 40} ${base} L -40 ${base} Z`
}

function closedAngular(points, base) {
  return `${angularPath(points)} L ${W + 40} ${base} L -40 ${base} Z`
}

/** 取 x 处的山脊高度（points 必须按 x 递增）。 */
function pointAt(points, x) {
  if (x <= points[0][0]) return points[0][1]
  const last = points[points.length - 1]
  if (x >= last[0]) return last[1]
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    if (x >= x0 && x <= x1) {
      const t = (x - x0) / (x1 - x0 || 1)
      return lerp(y0, y1, t)
    }
  }
  return last[1]
}

function slopeAt(points, x) {
  const d = 6
  return (pointAt(points, x + d) - pointAt(points, x - d)) / (2 * d)
}

/** 与山脊平行、下移 dy 的「内轮廓」。石分三面的第一面靠这几条线。 */
function offsetPath(points, dy) {
  return smoothPath(points.map(([x, y]) => [x, y + dy]))
}

/** 一笔。 */
function stroke(d, color, w, o, cap = 'round') {
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${num(w)}" stroke-linecap="${cap}" opacity="${num(o)}"/>`
}

/* ------------------------------------------------------------------ *
 * 笔触：披麻、斧劈、米点、苔点
 * ------------------------------------------------------------------ */

function hemp(points, { seed, count, x0, x1, spread, len = [10, 30], color = C.line, alpha = 0.34 }) {
  const rng = mulberry32(seed)
  const out = []
  // 皴法要「成群」：先撒几个笔群，再在群内落笔，避免沿坡均匀排成垂帘。
  const clusters = Math.max(3, Math.round(count / 9))
  for (let c = 0; c < clusters; c++) {
    const cx = lerp(x0, x1, rng())
    const n = 4 + Math.floor(rng() * 6)
    const groupAlpha = alpha * (0.55 + rng() * 0.55)
    for (let i = 0; i < n; i++) {
      const x = cx + (rng() * 2 - 1) * 30
      const y = pointAt(points, x) + 4 + Math.pow(rng(), 1.6) * spread
      const l = lerp(len[0], len[1], rng()) * (0.7 + rng() * 0.6)
      const slope = slopeAt(points, x)
      const dx = slope * l * 0.9 + (rng() * 2 - 1) * 10
      const bend = (rng() * 2 - 1) * 11
      out.push(
        stroke(
          `M ${num(x)} ${num(y)} q ${num(bend)} ${num(l * 0.42)} ${num(dx)} ${num(l)}`,
          color,
          0.9 + rng() * 1.1,
          groupAlpha * (0.5 + rng() * 0.7),
        ),
      )
    }
  }
  return out
}

function axeCut(points, { seed, count, x0, x1, spread, size = [14, 34], color = C.line, alpha = 0.12 }) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng())
    const y = pointAt(points, x) + 4 + rng() * spread
    const w = lerp(size[0], size[1], rng())
    const h = w * (0.42 + rng() * 0.5)
    const lean = (rng() * 2 - 1) * w * 0.3
    const d = `M ${num(x)} ${num(y)} l ${num(w)} ${num(h * 0.12)} l ${num(-w * 0.2)} ${num(h)} l ${num(-w * 0.62)} ${num(-h * 0.3)} Z`
    out.push(`<path d="${d}" fill="${color}" opacity="${num(alpha * (0.6 + rng() * 0.8))}"/>`)
    out.push(stroke(`M ${num(x + lean)} ${num(y)} l ${num(w * 0.86)} ${num(h * 0.2)}`, color, 1.6 + rng() * 1.8, alpha * 1.5))
    out.push(stroke(`M ${num(x + lean + w * 0.16)} ${num(y + h * 0.22)} l ${num(w * 0.5)} ${num(h * 0.18)}`, color, 0.9, alpha * 1.1))
  }
  return out
}

function miDots(points, { seed, count, x0, x1, spread, color = C.far, alpha = 0.3 }) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng())
    const y = pointAt(points, x) + 2 + rng() * spread
    const rx = 4 + rng() * 9
    const ry = 1.8 + rng() * 3.2
    out.push(
      `<ellipse cx="${num(x)}" cy="${num(y)}" rx="${num(rx)}" ry="${num(ry)}" fill="${color}" opacity="${num(alpha * (0.4 + rng() * 0.8))}" transform="rotate(${num((rng() * 2 - 1) * 12)} ${num(x)} ${num(y)})"/>`,
    )
  }
  return out
}

/**
 * 骨线：沿山脊一段一段地写，不是一条连续的矢量轮廓。
 * 每段长度、角度、墨色都抖一点，接缝处留白，远看才是「写」出来的边。
 */
function edgeInk(points, { seed, color = C.line, width = 2, alpha = 0.55, step = 24, jitter = 1.6 }) {
  const rng = mulberry32(seed)
  const out = []
  const x0 = points[0][0]
  const x1 = points[points.length - 1][0]
  for (let x = x0; x < x1; x += step * (0.65 + rng() * 0.8)) {
    const x2 = Math.min(x1, x + step * (0.55 + rng() * 0.9))
    if (x2 - x < 4) continue
    const y1 = pointAt(points, x) + (rng() * 2 - 1) * jitter
    const y2 = pointAt(points, x2) + (rng() * 2 - 1) * jitter
    const mx = (x + x2) / 2 + (rng() * 2 - 1) * 5
    const my = (y1 + y2) / 2 + (rng() * 2 - 1) * 4 + 1
    out.push(stroke(`M ${num(x)} ${num(y1)} Q ${num(mx)} ${num(my)} ${num(x2)} ${num(y2)}`, color, width * (0.65 + rng() * 0.75), alpha * (0.55 + rng() * 0.65)))
  }
  return out
}

function moss(points, { seed, count, x0, x1, color = C.line, alpha = 0.5 }) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng())
    const y = pointAt(points, x) + (rng() * 2 - 1) * 4
    const l = 2 + rng() * 5
    out.push(stroke(`M ${num(x)} ${num(y)} l ${num((rng() * 2 - 1) * 2)} ${num(l)}`, color, 2 + rng() * 2, alpha * (0.5 + rng() * 0.7)))
  }
  return out
}

/* ------------------------------------------------------------------ *
 * 点景
 * ------------------------------------------------------------------ */

/** 松针：一簇扇形针叶，从枝梢向外。 */
function needleCluster(cx, cy, side, len, seed) {
  const rng = mulberry32(seed)
  const out = []
  const center = side === 0 ? -Math.PI / 2 : side > 0 ? -0.85 : Math.PI + 0.85
  const n = 13
  for (let i = 0; i < n; i++) {
    const a = center + (i / (n - 1) - 0.5) * 1.55
    const L = len * (0.55 + rng() * 0.75)
    out.push(stroke(`M ${num(cx)} ${num(cy)} l ${num(Math.cos(a) * L)} ${num(Math.sin(a) * L)}`, C.line, 0.85, 0.5))
  }
  // 扇骨：两笔长针，把扇形收拢
  out.push(stroke(`M ${num(cx)} ${num(cy)} l ${num(Math.cos(center - 0.6) * len * 0.9)} ${num(Math.sin(center - 0.6) * len * 0.9)}`, C.line, 1, 0.42))
  out.push(stroke(`M ${num(cx)} ${num(cy)} l ${num(Math.cos(center + 0.6) * len * 0.9)} ${num(Math.sin(center + 0.6) * len * 0.9)}`, C.line, 1, 0.42))
  return out
}

/** 松：干、枝、针分层画；枝是蟹爪，针成扇。 */
function pine({ x, y, h, lean, flip }, seed) {
  const rng = mulberry32(seed)
  const bias = flip ? -1 : 1
  const top = y - h
  const tipX = x + lean * h * 0.6
  const out = []

  // 干：重笔 + 破笔
  out.push(stroke(`M ${num(x)} ${num(y)} C ${num(x + lean * h * 0.2)} ${num(y - h * 0.32)} ${num(x + lean * h * 0.44)} ${num(y - h * 0.68)} ${num(tipX)} ${num(top)}`, C.line, 4.2, 0.8))
  out.push(stroke(`M ${num(x - 2)} ${num(y - 2)} C ${num(x - 2 + lean * h * 0.2)} ${num(y - h * 0.32)} ${num(x + 2 + lean * h * 0.44)} ${num(y - h * 0.68)} ${num(tipX - 2)} ${num(top + 4)}`, C.line, 1.4, 0.45))
  // 树皮
  for (let i = 0; i < 7; i++) {
    const t = 0.14 + i * 0.11
    const px = x + (tipX - x) * t
    const py = y - h * t
    out.push(stroke(`M ${num(px - 3)} ${num(py)} q 3 ${num(-2 + rng() * 3)} 7 ${num(1 + rng() * 2)}`, C.line, 0.9, 0.28))
  }

  // 枝：六个层级，左右交错，末端微垂
  const tiers = [0.3, 0.42, 0.54, 0.66, 0.78, 0.88]
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i]
    const bx = x + (tipX - x) * t
    const by = y - h * t
    const side = (i % 2 === 0 ? 1 : -1) * bias
    const bl = h * (0.24 + rng() * 0.1)
    const ex = bx + side * bl
    const ey = by + 2 + bl * 0.06
    out.push(stroke(`M ${num(bx)} ${num(by)} C ${num(bx + side * bl * 0.3)} ${num(by - 7)} ${num(bx + side * bl * 0.72)} ${num(by - 5)} ${num(ex)} ${num(ey)}`, C.line, 2.5, 0.72))
    // 蟹爪：一折
    out.push(stroke(`M ${num(ex)} ${num(ey)} l ${num(side * 9)} ${num(-5)} l ${num(side * 7)} ${num(4)}`, C.line, 1.5, 0.55))
    // 针：枝梢一簇、枝中一簇
    out.push(...needleCluster(ex, ey, side, 17 + rng() * 7, seed + i * 3))
    out.push(...needleCluster(bx + side * bl * 0.6, by - 3, side, 13 + rng() * 5, seed + i * 3 + 1))
  }

  // 树冠：三簇压顶
  out.push(...needleCluster(tipX, top, 0, 20, seed + 91))
  out.push(...needleCluster(tipX - 10, top + 8, -1, 15, seed + 92))
  out.push(...needleCluster(tipX + 9, top + 12, 1, 15, seed + 93))
  return out
}

/** 界画水榭：台基、四柱、阑额、歇山翘角。 */
function pavilion({ x, y, w, h }) {
  const out = []
  const deck = y
  const eave = y - h * 0.52
  const ridge = y - h
  const colTop = eave - 2

  // 台基
  out.push(stroke(`M ${num(x - 12)} ${num(deck + 2)} L ${num(x + w + 12)} ${num(deck + 2)}`, C.line, 2.6, 0.7))
  out.push(stroke(`M ${num(x - 14)} ${num(deck + 7)} L ${num(x + w + 14)} ${num(deck + 7)}`, C.line, 1, 0.3))
  // 四柱
  for (const cx of [x + 8, x + w * 0.36, x + w * 0.64, x + w - 8]) {
    out.push(stroke(`M ${num(cx)} ${num(deck)} L ${num(cx)} ${num(colTop)}`, C.line, 1.9, 0.72))
  }
  // 阑额 / 地栿
  out.push(stroke(`M ${num(x + 5)} ${num(colTop)} L ${num(x + w - 5)} ${num(colTop)}`, C.line, 1.7, 0.62))
  out.push(stroke(`M ${num(x + 5)} ${num(y - h * 0.22)} L ${num(x + w - 5)} ${num(y - h * 0.22)}`, C.line, 1.2, 0.48))
  // 栏板
  for (let i = 1; i < 8; i++) {
    const cx = x + 8 + ((w - 16) * i) / 8
    out.push(stroke(`M ${num(cx)} ${num(y - h * 0.22)} L ${num(cx)} ${num(deck)}`, C.line, 0.8, 0.32))
  }
  // 檐口
  out.push(stroke(`M ${num(x - 20)} ${num(eave + 1)} L ${num(x + w + 20)} ${num(eave + 1)}`, C.line, 2, 0.55))
  // 歇山屋面：脊短，两坡内凹，檐角上翘
  const leftTip = [x - 26, eave - 8]
  const rightTip = [x + w + 26, eave - 8]
  const rl = [x + w * 0.44, ridge]
  const rr = [x + w * 0.56, ridge]
  const roof = `M ${num(leftTip[0])} ${num(leftTip[1])} C ${num(x + w * 0.02)} ${num(eave + 2)} ${num(x + w * 0.16)} ${num(ridge + 16)} ${num(rl[0])} ${num(rl[1])} L ${num(rr[0])} ${num(rr[1])} C ${num(x + w * 0.84)} ${num(ridge + 16)} ${num(x + w * 0.98)} ${num(eave + 2)} ${num(rightTip[0])} ${num(rightTip[1])}`
  out.push(`<path d="${roof} L ${num(x + w * 0.7)} ${num(eave + 4)} L ${num(x + w * 0.3)} ${num(eave + 4)} Z" fill="${C.line}" opacity="0.09"/>`)
  out.push(stroke(roof, C.line, 1.8, 0.72))
  out.push(stroke(`M ${num(rl[0])} ${num(ridge)} L ${num(rr[0])} ${num(ridge)}`, C.line, 3.2, 0.8))
  // 檐角：两笔上挑
  out.push(stroke(`M ${num(leftTip[0] - 2)} ${num(leftTip[1])} q -6 -6 -12 -6`, C.line, 1.6, 0.55))
  out.push(stroke(`M ${num(rightTip[0] + 2)} ${num(rightTip[1])} q 6 -6 12 -6`, C.line, 1.6, 0.55))
  // 窗
  out.push(`<rect x="${num(x + w * 0.44)}" y="${num(colTop + h * 0.07)}" width="${num(w * 0.12)}" height="${num(h * 0.19)}" fill="${C.line}" opacity="0.2"/>`)
  return out
}

/** 木栈桥：从岸石伸进水面，几根立柱，板面略斜。 */
function pier({ x, y, w }, seed) {
  const rng = mulberry32(seed)
  const out = []
  out.push(stroke(`M ${num(x)} ${num(y - 2)} L ${num(x + w)} ${num(y + 4)}`, C.line, 2.2, 0.62))
  out.push(stroke(`M ${num(x)} ${num(y - 6)} L ${num(x + w - 4)} ${num(y + 1)}`, C.line, 1.2, 0.4))
  for (let i = 1; i < 9; i++) {
    const t = i / 9
    const px = x + w * t
    const py = y - 2 + 6 * t
    out.push(stroke(`M ${num(px)} ${num(py)} l 2 ${num(8 + rng() * 8)}`, C.line, 0.8, 0.32))
  }
  for (let i = 0; i < 4; i++) {
    const px = x + 8 + ((w - 16) * i) / 3
    const py = y - 1 + (6 * (px - x)) / w
    out.push(stroke(`M ${num(px)} ${num(py)} l 1 ${num(18 + rng() * 10)}`, C.line, 1.3, 0.5))
  }
  out.push(stroke(`M ${num(x + 6)} ${num(y - 14)} L ${num(x + w - 8)} ${num(y - 8)}`, C.line, 1.1, 0.42))
  for (let i = 0; i < 3; i++) {
    const px = x + 12 + ((w - 26) * i) / 2
    out.push(stroke(`M ${num(px)} ${num(y - 13 + (6 * (px - x)) / w)} l 0 ${num(10)}`, C.line, 0.8, 0.35))
  }
  return out
}

/** 瀑布：崖口一痕，落水几笔，半途没入雾里。 */
function waterfall({ x, y, h, w }) {
  const out = []
  out.push(stroke(`M ${num(x - w * 0.7)} ${num(y + 2)} Q ${num(x - w * 0.2)} ${num(y - 4)} ${num(x + w * 0.2)} ${num(y + 1)}`, C.line, 2.2, 0.62))
  // 三笔落水，越往下越淡，笔断意连
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * w * 0.42
    const y0 = y + h * 0.05 + i * 4
    const y1 = y + h * (0.7 + i * 0.07)
    out.push(stroke(`M ${num(x + dx)} ${num(y0)} C ${num(x + dx + w * 0.34)} ${num(y0 + h * 0.3)} ${num(x + dx - w * 0.28)} ${num(y1 - h * 0.2)} ${num(x + dx + w * 0.08)} ${num(y1)}`, C.mist, 4.2 - i, 0.52 - i * 0.1))
  }
  out.push(stroke(`M ${num(x - w * 0.5)} ${num(y + 2)} C ${num(x - w * 0.95)} ${num(y + h * 0.4)} ${num(x - w * 0.2)} ${num(y + h * 0.62)} ${num(x - w * 0.5)} ${num(y + h * 0.8)}`, C.line, 1.5, 0.42))
  out.push(stroke(`M ${num(x + w * 0.6)} ${num(y + 2)} C ${num(x + w * 1.05)} ${num(y + h * 0.4)} ${num(x + w * 0.2)} ${num(y + h * 0.66)} ${num(x + w * 0.45)} ${num(y + h * 0.84)}`, C.line, 1.3, 0.38))
  out.push(`<ellipse cx="${num(x)}" cy="${num(y + h * 0.82)}" rx="${num(w * 2.1)}" ry="${num(h * 0.14)}" fill="${C.mist}" opacity="0.38" filter="url(#ink-fSoft)"/>`)
  out.push(stroke(`M ${num(x - w * 1.2)} ${num(y + h * 0.9)} Q ${num(x)} ${num(y + h * 0.84)} ${num(x + w * 1.3)} ${num(y + h * 0.92)}`, C.line, 0.9, 0.25))
  return out
}

/** 乌篷船。 */
function boat({ x, y, s }) {
  const out = []
  out.push(stroke(`M ${x - 26 * s} ${y} Q ${x - 4 * s} ${y + 13 * s} ${x + 18 * s} ${y + 9 * s} Q ${x + 30 * s} ${y + 6 * s} ${x + 34 * s} ${y - 2 * s}`, C.line, 2.6, 0.8))
  out.push(stroke(`M ${x - 26 * s} ${y} Q ${x + 2 * s} ${y - 5 * s} ${x + 34 * s} ${y - 2 * s}`, C.line, 1.2, 0.55))
  out.push(stroke(`M ${x - 4 * s} ${y - 2 * s} Q ${x + 6 * s} ${y - 19 * s} ${x + 17 * s} ${y - 3 * s}`, C.line, 2, 0.72))
  out.push(stroke(`M ${x + 3 * s} ${y - 6 * s} Q ${x + 8 * s} ${y - 16 * s} ${x + 14 * s} ${y - 7 * s}`, C.line, 0.9, 0.4))
  out.push(stroke(`M ${x + 24 * s} ${y - 1 * s} L ${x + 40 * s} ${y - 30 * s}`, C.line, 1.3, 0.6))
  out.push(stroke(`M ${x - 34 * s} ${y + 8 * s} Q ${x - 6 * s} ${y + 14 * s} ${x + 20 * s} ${y + 12 * s}`, C.water, 1, 0.35))
  return out
}

function birds(list) {
  return list.map(([x, y]) => stroke(`M ${num(x - 8)} ${num(y)} q 8 -7 16 0 M ${num(x + 8)} ${num(y)} q 8 -7 16 0`, C.line, 1.3, 0.55))
}

function reeds({ x, y, count, spread }, seed) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const bx = x + rng() * spread
    const by = y + rng() * 8
    const h = 34 + rng() * 52
    const lean = (rng() * 2 - 1) * 12
    out.push(stroke(`M ${num(bx)} ${num(by)} Q ${num(bx + lean * 0.4)} ${num(by - h * 0.6)} ${num(bx + lean)} ${num(by - h)}`, C.line, 1, 0.45))
    for (let k = 0; k < 2; k++) {
      const t = 0.45 + rng() * 0.4
      out.push(stroke(`M ${num(bx + lean * t * 0.7)} ${num(by - h * t)} q ${num(10 + rng() * 8)} ${num(2 + rng() * 6)} ${num(20 + rng() * 10)} ${num(-6 + rng() * 4)}`, C.moss, 0.9, 0.35))
    }
  }
  return out
}

/** 点叶树：一株斜出的杂树，叶用横点。 */
function bankTree({ x, y, h, lean }, seed) {
  const rng = mulberry32(seed)
  const out = []
  const tipX = x + lean * h * 0.6
  out.push(stroke(`M ${num(x)} ${num(y)} Q ${num(x + lean * h * 0.3)} ${num(y - h * 0.5)} ${num(tipX)} ${num(y - h)}`, C.line, 2.8, 0.72))
  for (let i = 0; i < 4; i++) {
    const t = 0.35 + i * 0.16
    const bx = x + (tipX - x) * t
    const by = y - h * t
    const side = i % 2 === 0 ? 1 : -1
    out.push(stroke(`M ${num(bx)} ${num(by)} Q ${num(bx + side * 24)} ${num(by - 10)} ${num(bx + side * 40)} ${num(by - 18)}`, C.line, 1.4, 0.5))
    for (let k = 0; k < 7; k++) {
      const lx = bx + side * (14 + rng() * 30)
      const ly = by - 12 - rng() * 26
      out.push(`<ellipse cx="${num(lx)}" cy="${num(ly)}" rx="${num(2 + rng() * 3)}" ry="${num(1.2 + rng() * 1.6)}" fill="${C.moss}" opacity="${num(0.3 + rng() * 0.35)}"/>`)
    }
  }
  return out
}

/* ------------------------------------------------------------------ *
 * 画面
 * ------------------------------------------------------------------ */

/** 雾带：三条水平雾，用模糊椭圆，不要用粗线（粗线会变成白条）。 */
function mistBand(y, items, varName, defaults) {
  const groups = items.map((it, i) => {
    const [cx, rx, ry] = it
    return `<g opacity="var(--ink-cloud-${varName}${i + 1},${defaults[i]})"><ellipse cx="${cx}" cy="${y + i * 26}" rx="${rx}" ry="${ry}" fill="${C.mist}"/></g>`
  })
  return `<g filter="url(#ink-fMist)">${groups.join('\n')}</g>`
}

/** 破墨：石面内部的深浅水痕，打破平涂。 */
function washes(points, { seed, count, x0, x1, spread, color = C.near, alpha = 0.08, size = [90, 240] }) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const cx = lerp(x0, x1, rng())
    const cy = pointAt(points, cx) + 18 + rng() * spread
    const rx = lerp(size[0], size[1], rng()) * 0.5
    const ry = rx * (0.2 + rng() * 0.22)
    const k = 0.5 + rng() * 0.3
    const d = `M ${num(cx - rx)} ${num(cy)} Q ${num(cx - rx * k)} ${num(cy - ry)} ${num(cx)} ${num(cy - ry * 0.65)} Q ${num(cx + rx * k)} ${num(cy - ry * 0.32)} ${num(cx + rx)} ${num(cy)} Q ${num(cx + rx * 0.45)} ${num(cy + ry * 0.9)} ${num(cx - rx * 0.2)} ${num(cy + ry * 0.78)} Q ${num(cx - rx * 0.78)} ${num(cy + ry * 0.5)} ${num(cx - rx)} ${num(cy)} Z`
    out.push(`<path d="${d}" fill="${color}" opacity="${num(alpha * (0.5 + rng() * 0.9))}"/>`)
  }
  return out
}

/** 干笔：沿石脊的短擦，给边缘一点毛。 */
function dryBrush(points, { seed, count, x0, x1, color = C.line, alpha = 0.3 }) {
  const rng = mulberry32(seed)
  const out = []
  for (let i = 0; i < count; i++) {
    const x = lerp(x0, x1, rng())
    const y = pointAt(points, x) + (rng() * 2 - 1) * 3
    const l = 6 + rng() * 14
    out.push(stroke(`M ${num(x)} ${num(y)} l ${num(l)} ${num((rng() * 2 - 1) * 2)}`, color, 1.3 + rng() * 1.1, alpha * (0.5 + rng() * 0.6)))
  }
  return out
}

function buildScene() {
  const out = []

  /* ---- defs ---- */
  out.push(`<defs>
  <linearGradient id="ink-gSky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${cssVar('sky-top')}"/>
    <stop offset="0.62" stop-color="${cssVar('sky-mid')}"/>
    <stop offset="1" stop-color="${cssVar('sky-low')}"/>
  </linearGradient>
  <linearGradient id="ink-gFar" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.far}" stop-opacity="0.5"/>
    <stop offset="0.55" stop-color="${C.far}" stop-opacity="0.26"/>
    <stop offset="1" stop-color="${C.far}" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="ink-gMid" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.mid}" stop-opacity="0.4"/>
    <stop offset="0.66" stop-color="${C.mid}" stop-opacity="0.26"/>
    <stop offset="1" stop-color="${C.mid}" stop-opacity="0.1"/>
  </linearGradient>
  <linearGradient id="ink-gNear" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.near}" stop-opacity="0.7"/>
    <stop offset="0.7" stop-color="${C.near}" stop-opacity="0.46"/>
    <stop offset="1" stop-color="${C.near}" stop-opacity="0.22"/>
  </linearGradient>
  <linearGradient id="ink-gWater" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.water}" stop-opacity="0"/>
    <stop offset="0.16" stop-color="${C.water}" stop-opacity="0.28"/>
    <stop offset="0.55" stop-color="${C.water}" stop-opacity="0.2"/>
    <stop offset="1" stop-color="${C.water}" stop-opacity="0.1"/>
  </linearGradient>
  <radialGradient id="ink-gSunGlow">
    <stop offset="0" stop-color="${C.sun}" stop-opacity="0.38"/>
    <stop offset="0.6" stop-color="${C.sun}" stop-opacity="0.1"/>
    <stop offset="1" stop-color="${C.sun}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="ink-gShade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.near}" stop-opacity="0"/>
    <stop offset="1" stop-color="${C.near}" stop-opacity="0.26"/>
  </linearGradient>
  <linearGradient id="ink-gShadeNear" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.near}" stop-opacity="0.05"/>
    <stop offset="1" stop-color="${C.near}" stop-opacity="0.3"/>
  </linearGradient>
  <pattern id="ink-silk-weave" width="7" height="7" patternUnits="userSpaceOnUse">
    <path d="M0 0H7M0 0V7" fill="none" stroke="${C.silk2}" stroke-width="0.7" opacity="0.5"/>
  </pattern>
  <pattern id="ink-silk-fiber" width="23" height="17" patternUnits="userSpaceOnUse" patternTransform="rotate(1.6)">
    <path d="M0 4H23M0 13H23" fill="none" stroke="${C.silk2}" stroke-width="0.45" opacity="0.3"/>
  </pattern>
  <clipPath id="ink-c-far"><path d="${closedPath(S.ridges.far.points, S.ridges.far.base)}"/></clipPath>
  <clipPath id="ink-c-midLeft"><path d="${closedPath(S.ridges.midLeft.points, S.ridges.midLeft.base)}"/></clipPath>
  <clipPath id="ink-c-midRight"><path d="${closedPath(S.ridges.midRight.points, S.ridges.midRight.base)}"/></clipPath>
  <clipPath id="ink-c-near"><path d="${closedAngular(S.ridges.nearCliff.points, S.ridges.nearCliff.base)}"/></clipPath>
  <clipPath id="ink-c-left"><path d="${closedPath(S.ridges.leftBank.points, S.ridges.leftBank.base)}"/></clipPath>
  <clipPath id="ink-c-water"><rect x="-40" y="${S.water.top}" width="${W + 80}" height="${S.water.bottom - S.water.top}"/></clipPath>
  <filter id="ink-fSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="ink-fMist" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="26"/></filter>
</defs>`)

  /* ---- 绢底与天光 ---- */
  out.push(`<rect width="${W}" height="${H}" fill="${C.silk}"/>`)
  out.push(`<rect width="${W}" height="${H}" fill="${cssVar('sky-top')}"/>`)
  out.push(`<rect width="${W}" height="${H}" fill="url(#ink-gSky)"/>`)

  /* ---- 日轮：淡金圆盘，一圈赭线，不发光 ---- */
  out.push(`<g id="ink-sun-disc">
  <circle cx="${S.sun.x}" cy="${S.sun.y}" r="${S.sun.r * 3.2}" fill="url(#ink-gSunGlow)"/>
  <circle cx="${S.sun.x}" cy="${S.sun.y}" r="${S.sun.r}" fill="${C.sun}" opacity="${cssVar('sun-o', '0.8')}"/>
  <circle cx="${S.sun.x}" cy="${S.sun.y}" r="${S.sun.r}" fill="none" stroke="${C.ochre}" stroke-width="1.1" opacity="0.22"/>
  </g>`)

  /* ---- 远山：淡墨、米点、两三条内轮廓 ---- */
  const far = S.ridges.far
  out.push(`<g id="ink-range-far">
  <path d="${closedPath(far.points, far.base)}" fill="url(#ink-gFar)"/>
  ${edgeInk(far.points, { seed: S.seeds.far + 9, color: C.far, width: 2.2, alpha: 0.5, step: 30 }).join('\n  ')}
  <g clip-path="url(#ink-c-far)">
    ${[16, 44, 84].map((dy) => stroke(offsetPath(far.points, dy), C.far, 1.2, 0.26)).join('\n    ')}
    ${washes(far.points, { seed: S.seeds.far + 21, count: 7, x0: -40, x1: W + 40, spread: 80, color: C.indigo, alpha: 0.09, size: [160, 320] }).join('\n    ')}
    ${miDots(far.points, { seed: S.seeds.far, count: 140, x0: -40, x1: W + 40, spread: 40, color: C.far, alpha: 0.22 }).join('\n    ')}
    ${miDots(far.points, { seed: S.seeds.far + 1, count: 80, x0: -40, x1: W + 40, spread: 84, color: C.indigo, alpha: 0.09 }).join('\n    ')}
  </g>
  <path d="${smoothPath(far.points)}" fill="none" stroke="${C.line}" stroke-width="0.9" opacity="0.16"/>
  </g>`)

  /* ---- 高云 ---- */
  out.push(`<g id="ink-mist-high">
  ${mistBand(352, [[300, 760, 26], [1120, 700, 30]], 'h', [0.13, 0.09])}
  </g>`)

  /* ---- 水面：淡染 + 一道水线 + 细波 ---- */
  out.push(`<rect x="-40" y="${S.water.top}" width="${W + 80}" height="${S.water.bottom - S.water.top}" fill="url(#ink-gWater)"/>`)
  for (let x = -40; x < W + 40; x += 96) {
    out.push(stroke(`M ${x} ${S.water.top} q 48 -2 96 0`, C.water, 1, 0.16))
  }
  // 山影入水：右岸的淡倒影，只在水线以下
  out.push(`<path d="M 1140 600 L 1600 600 L 1600 742 Q 1400 720 1140 748 Z" fill="${C.near}" opacity="0.06"/>`)
  const waves = []
  const wrng = mulberry32(S.seeds.water)
  for (let row = 0; row < 15; row++) {
    const y = 634 + row * 18
    let d = ''
    const off = (row % 2) * 70
    for (let x = -40 + off; x < W + 60; x += 210) {
      d += `M ${num(x)} ${num(y)} q 32 -2.2 64 0 `
    }
    waves.push(stroke(d, C.water, 0.9 + wrng() * 0.4, 0.07 + wrng() * 0.1))
  }
  for (let i = 0; i < 6; i++) {
    const y = 812 + i * 12
    waves.push(stroke(`M ${-40 + i * 80} ${y} q 130 -3 280 0`, C.water, 1.1, 0.12))
  }
  out.push(`<g clip-path="url(#ink-c-water)">${waves.join('\n')}</g>`)

  /* ---- 中景左：对岸低丘（侧栏后的暗部） ---- */
  const midLeft = S.ridges.midLeft
  out.push(`<g id="ink-range-mid-left">
  <path d="${closedPath(midLeft.points, midLeft.base)}" fill="url(#ink-gMid)" opacity="0.62"/>
  <g clip-path="url(#ink-c-midLeft)">
    ${[14, 40].map((dy) => stroke(offsetPath(midLeft.points, dy), C.line, 1.3, 0.28)).join('\n    ')}
    ${hemp(midLeft.points, { seed: S.seeds.midLeft, count: 90, x0: -20, x1: 400, spread: 110, len: [9, 20], color: C.line, alpha: 0.34 }).join('\n    ')}
    ${washes(midLeft.points, { seed: S.seeds.midLeft + 21, count: 6, x0: -20, x1: 400, spread: 100, color: C.indigo, alpha: 0.1, size: [120, 260] }).join('\n    ')}
    ${dryBrush(midLeft.points, { seed: S.seeds.midLeft + 22, count: 22, x0: -20, x1: 392, alpha: 0.24 }).join('\n    ')}
    ${moss(midLeft.points, { seed: S.seeds.midLeft + 3, count: 22, x0: -20, x1: 392, color: C.line, alpha: 0.5 }).join('\n    ')}
  </g>
  ${edgeInk(midLeft.points, { seed: S.seeds.midLeft + 9, color: C.line, width: 2.4, alpha: 0.58, step: 26 }).join('\n  ')}
  </g>`)

  /* ---- 中景右：主峰，骨线与斧劈都在这里 ---- */
  const midRight = S.ridges.midRight
  out.push(`<g id="ink-range-mid">
  <path d="${closedPath(midRight.points, midRight.base)}" fill="url(#ink-gMid)"/>
  <g clip-path="url(#ink-c-midRight)">
    <path d="M ${W - 6} 300 L ${W - 6} ${midRight.base} L 1180 ${midRight.base} Z" fill="url(#ink-gShade)" opacity="0.7"/>
    ${[18, 46, 92].map((dy) => stroke(offsetPath(midRight.points, dy), C.line, 1.5, 0.3)).join('\n    ')}
    ${hemp(midRight.points, { seed: S.seeds.midRight, count: 170, x0: 1000, x1: W + 20, spread: 210, len: [10, 26], color: C.line, alpha: 0.36 }).join('\n    ')}
    ${axeCut(midRight.points, { seed: S.seeds.midRight + 2, count: 54, x0: 1360, x1: W + 10, spread: 210, size: [12, 30], color: C.line, alpha: 0.12 }).join('\n    ')}
    ${washes(midRight.points, { seed: S.seeds.midRight + 21, count: 9, x0: 1120, x1: W + 10, spread: 220, color: C.indigo, alpha: 0.1, size: [140, 300] }).join('\n    ')}
    ${dryBrush(midRight.points, { seed: S.seeds.midRight + 22, count: 34, x0: 1120, x1: W + 10, alpha: 0.28 }).join('\n    ')}
    ${moss(midRight.points, { seed: S.seeds.midRight + 5, count: 40, x0: 980, x1: W + 20, color: C.line, alpha: 0.55 }).join('\n    ')}
    ${miDots(midRight.points, { seed: S.seeds.midRight + 7, count: 40, x0: 1000, x1: W + 20, spread: 120, color: C.indigo, alpha: 0.09 }).join('\n    ')}
  </g>
  ${edgeInk(midRight.points, { seed: S.seeds.midRight + 9, color: C.line, width: 3.1, alpha: 0.68, step: 28 }).join('\n  ')}
  </g>`)

  /* ---- 低云：山脚与水面之间的横雾 ---- */
  out.push(`<g id="ink-mist-low" filter="url(#ink-fMist)">
  <ellipse cx="250" cy="548" rx="230" ry="12" fill="${C.mist}" opacity="var(--ink-cloud-l1,0.04)"/>
  <ellipse cx="700" cy="560" rx="280" ry="10" fill="${C.mist}" opacity="var(--ink-cloud-l2,0.03)"/>
  <ellipse cx="1120" cy="552" rx="240" ry="11" fill="${C.mist}" opacity="var(--ink-cloud-l3,0.04)"/>
  <ellipse cx="1460" cy="566" rx="200" ry="9" fill="${C.mist}" opacity="var(--ink-cloud-l4,0.03)"/>
  </g>`)

  /* ---- 左岸沙洲 ---- */
  const leftBank = S.ridges.leftBank
  out.push(`<g id="ink-bank-left">
  <path d="${closedPath(leftBank.points, leftBank.base)}" fill="url(#ink-gNear)" opacity="0.5"/>
  <g clip-path="url(#ink-c-left)">
    ${[12, 34].map((dy) => stroke(offsetPath(leftBank.points, dy), C.line, 1.2, 0.26)).join('\n    ')}
    ${hemp(leftBank.points, { seed: S.seeds.bank, count: 70, x0: -30, x1: 380, spread: 86, len: [8, 18], color: C.line, alpha: 0.3 }).join('\n    ')}
    ${washes(leftBank.points, { seed: S.seeds.bank + 21, count: 5, x0: 0, x1: 360, spread: 80, color: C.near, alpha: 0.09, size: [100, 200] }).join('\n    ')}
    ${moss(leftBank.points, { seed: S.seeds.bank + 2, count: 30, x0: -20, x1: 380, color: C.line, alpha: 0.5 }).join('\n    ')}
    ${reeds(S.reeds, S.seeds.bank + 4).join('\n    ')}
    ${bankTree(S.bankTree, S.seeds.bank + 6).join('\n    ')}
  </g>
  <path d="${smoothPath(leftBank.points)}" fill="none" stroke="${C.line}" stroke-width="1.8" opacity="0.45"/>
  </g>`)

  /* ---- 近景右：石矶。折线勾轮廓，斧劈扫面 ---- */
  const near = S.ridges.nearCliff
  out.push(`<g id="ink-bank-near">
  <path d="${closedAngular(near.points, near.base)}" fill="url(#ink-gNear)"/>
  <g clip-path="url(#ink-c-near)">
    <path d="M 1080 ${near.base} L 1080 760 L ${W} 470 L ${W} ${near.base} Z" fill="url(#ink-gShadeNear)" opacity="0.8"/>
    ${axeCut(near.points, { seed: S.seeds.near, count: 90, x0: 1080, x1: W + 20, spread: 210, size: [12, 28], color: C.line, alpha: 0.11 }).join('\n    ')}
    ${hemp(near.points, { seed: S.seeds.near + 2, count: 90, x0: 1100, x1: W + 20, spread: 130, len: [10, 24], color: C.line, alpha: 0.32 }).join('\n    ')}
    ${washes(near.points, { seed: S.seeds.near + 21, count: 7, x0: 1180, x1: W + 10, spread: 110, color: C.near, alpha: 0.11, size: [110, 220] }).join('\n    ')}
    ${moss(near.points, { seed: S.seeds.near + 4, count: 54, x0: 1090, x1: W + 20, color: C.line, alpha: 0.6 }).join('\n    ')}
    ${miDots(near.points, { seed: S.seeds.near + 8, count: 48, x0: 1100, x1: W + 20, spread: 100, color: C.shade, alpha: 0.14 }).join('\n    ')}
  </g>
  ${edgeInk(near.points, { seed: S.seeds.near + 9, color: C.line, width: 3.6, alpha: 0.72, step: 22, jitter: 2.2 }).join('\n  ')}
  </g>`)

  /* ---- 点景 ---- */
  out.push(`<g id="ink-pines">${S.pines.map((p, i) => pine(p, S.seeds.pines + i)).flat().join('\n')}</g>`)
  out.push(`<g id="ink-pavilion">${pavilion(S.pavilion).join('\n')}</g>`)
  out.push(`<g id="ink-waterfall">${waterfall(S.waterfall).join('\n')}</g>`)
  out.push(`<g id="ink-bridge">${pier(S.bridge, S.seeds.bank + 9).join('\n')}</g>`)
  out.push(`<g id="ink-boat">${boat(S.boat).join('\n')}</g>`)
  out.push(`<g id="ink-foreground">
  <path d="M -40 900 L -40 862 Q 260 848 560 858 T 1180 852 Q 1400 848 1640 862 L 1640 900 Z" fill="${C.near}" opacity="0.1"/>
  ${stroke('M -20 856 Q 300 844 620 854 T 1200 848', C.line, 1.2, 0.24)}
  </g>`)
  out.push(`<g id="ink-birds">${birds(S.birds).join('\n')}</g>`)

  /* ---- 雪：只加在最上层，靠 --ink-snow-o 开关 ---- */
  out.push(`<g id="ink-snow" opacity="var(--ink-snow-o,0)">
  <path d="${smoothPath(far.points)}" fill="none" stroke="${C.snow}" stroke-width="3.4" opacity="0.7"/>
  <path d="${smoothPath(midRight.points)}" fill="none" stroke="${C.snow}" stroke-width="3" opacity="0.55"/>
  <path d="${angularPath(near.points)}" fill="none" stroke="${C.snow}" stroke-width="2.6" opacity="0.5"/>
  ${Array.from({ length: 24 }, (_, i) => {
    const x = 60 + i * 66
    const y = pointAt(i % 2 ? near.points : midRight.points, x) + 4
    return `<ellipse cx="${x}" cy="${num(y)}" rx="${num(6 + (i % 4) * 3)}" ry="2.4" fill="${C.snow}" opacity="${(0.4 + (i % 3) * 0.12).toFixed(2)}"/>`
  }).join('\n  ')}
  </g>`)

  /* ---- 底部烟岚 ---- */
  out.push(`<g id="ink-hush" filter="url(#ink-fMist)">
  <ellipse cx="820" cy="892" rx="660" ry="54" fill="${C.mist}" opacity="var(--ink-hush-1,0.34)"/>
  <ellipse cx="280" cy="880" rx="320" ry="40" fill="${C.mist}" opacity="var(--ink-hush-2,0.26)"/>
  <ellipse cx="1420" cy="884" rx="280" ry="44" fill="${C.mist}" opacity="var(--ink-hush-3,0.22)"/>
  <ellipse cx="640" cy="852" rx="240" ry="26" fill="${C.mist}" opacity="var(--ink-hush-4,0.14)"/>
  </g>`)

  /* ---- 绢纹与旧色 ---- */
  out.push(`<g id="ink-silk-grain" pointer-events="none">
  <ellipse cx="1478" cy="824" rx="140" ry="60" fill="${C.ochre}" opacity="0.035"/>
  <ellipse cx="120" cy="764" rx="150" ry="70" fill="${C.ochre}" opacity="0.03"/>
  <ellipse cx="430" cy="40" rx="180" ry="44" fill="${C.silk2}" opacity="0.16"/>
  <ellipse cx="1180" cy="60" rx="150" ry="36" fill="${C.silk2}" opacity="0.12"/>
  </g>`)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">\n${out.join('\n')}\n</svg>\n`
}

/* ------------------------------------------------------------------ *
 * 落盘
 * ------------------------------------------------------------------ */

const svg = buildScene()
if (process.argv.includes('--print')) {
  const groups = [...svg.matchAll(/<g id="([^"]+)"/g)].map((m) => m[1])
  console.log(`groups: ${groups.join(', ')}`)
  console.log(`bytes: ${Buffer.byteLength(svg)}`)
} else {
  writeFileSync(OUT, svg)
  console.log(`wrote ${OUT} (${Buffer.byteLength(svg)} bytes)`)
}
