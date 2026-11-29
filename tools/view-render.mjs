/**
 * 把 scene.svg 按「取景方案」变换成一张可烘焙的 SVG。
 *
 * 三种手段，都只改画稿的**外部**，不动内部几何：
 *   1. viewBox —— 真正的取景（推近 / 拉远 / 上移）
 *   2. 元素开关 —— 船、日盘藏起来
 *   3. 变量覆盖 —— 雾的厚薄、墨的浓淡
 *
 * 为什么不改几何：手绘的三条脊线是这张画的骨，改一根控制点整幅就散了。
 * 实测过两次（真实 DEM 替换轮廓），都比手绘差。
 */
import { readFileSync } from 'node:fs'

/** 从 scene.svg 里摘掉某个 id 的整段（含嵌套 g）。 */
function dropGroup(svg, id) {
  const start = svg.indexOf(`<g id="${id}"`)
  if (start < 0) return svg
  let i = start
  let depth = 0
  while (i < svg.length) {
    const open = svg.indexOf('<g', i)
    const close = svg.indexOf('</g>', i)
    if (close < 0) break
    if (open >= 0 && open < close) {
      depth += 1
      i = open + 2
    } else {
      depth -= 1
      i = close + 4
      if (depth === 0) return (svg.slice(0, start) + svg.slice(i)).replace(/\n\s*\n/g, '\n')
    }
  }
  return svg
}

/**
 * 变换画稿。
 *
 * @param svg - scene.svg 原文
 * @param view - 方案定义（art/views.mjs 的一项）
 */
export function shapeScene(svg, view) {
  let out = svg

  // 1. 取景框：最强的构图手段
  out = out.replace(/viewBox="[^"]+"/, `viewBox="${view.viewBox}"`)

  // 2. 元素开关
  if (!view.boat) out = dropGroup(out, 'ink-boat')
  if (!view.sun) out = dropGroup(out, 'ink-sun-disc')

  // 3. 雾的厚薄：场景里 9 条雾带读 --ink-cloud-* 与 --ink-hush-*，
  //    这里把它们的默认值乘上系数后写死成新的默认值。
  //    （SVG 内联的 var(--x, 默认值) 第二参数就是兜底，直接改它。）
  out = out.replace(/var\((--ink-(?:cloud|hush)-[a-z0-9]+),([\d.]+)\)/g, (m, name, dflt) => {
    const scaled = Math.min(1, Number(dflt) * view.mist)
    return `var(${name},${scaled.toFixed(3)})`
  })

  // 4. 积墨浓淡：三条 shade 渐变的 stop-opacity 乘系数
  out = scaleShadeStops(out, view.shade)

  // 5. 远山 / 中景淡出
  //    「烟岚」靠层次，不靠雾的浓度——只加雾只会让画面发白。
  //    远山压到 0.42、中景压到 0.82，近山不动，三层各有色阶才是「深远」。
  if (typeof view.farFade === 'number' && Math.abs(view.farFade - 1) > 0.01) {
    out = out.replace(
      /<g id="ink-range-far">/,
      `<g id="ink-range-far" opacity="${view.farFade}">`,
    )
  }
  if (typeof view.midFade === 'number' && Math.abs(view.midFade - 1) > 0.01) {
    out = out.replace(
      /<g id="ink-range-mid"([^>]*)>/,
      `<g id="ink-range-mid"$1 opacity="${view.midFade}">`,
    )
  }

  return out
}

/** 按系数缩放 ink-gShade / ink-gShadeNear 里的 stop-opacity。 */
function scaleShadeStops(svg, factor) {
  if (Math.abs(factor - 1) < 0.01) return svg
  return svg.replace(
    /(<linearGradient id="ink-gShade(?:Near)?"[^>]*>)([\s\S]*?)(<\/linearGradient>)/g,
    (m, open, body, close) => {
      const scaled = body.replace(/stop-opacity="([\d.]+)"/g, (mm, v) => {
        return `stop-opacity="${Math.min(1, Number(v) * factor).toFixed(3)}"`
      })
      return open + scaled + close
    },
  )
}
