# dsh-ink-landscape · 溪山书斋 / 星河渡

为 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）做的**沉浸式皮肤插件**：
两套可选主题 —— 宣纸水墨的**山水**，和以真实银河照片为底的**星空** —— 都做到「画面在界面之下流动，而不是贴一张壁纸」。

[![License: MIT](https://img.shields.io/badge/license-MIT-black.svg)](LICENSE)
[![Assets: CC BY 4.0](https://img.shields.io/badge/assets-CC%20BY%204.0-blue.svg)](NOTICE.md)
[![Platform: DSH web](https://img.shields.io/badge/platform-DSH%20web-4a7f6b.svg)](#兼容性)
[![Version](https://img.shields.io/badge/version-0.5.1-a8362a.svg)](package.json)

![山水 · 浅色（宣纸晨岚）](docs/hero-light.webp)

---

## 一、这是什么

DSH 的界面完全由一套 `--dsw-*` 设计令牌驱动。这个插件不去改组件，而是：

1. 用官方接口 `theme.overrideTokens()` 叠一整层令牌（约 160 个），把「纸/墨/朱砂」或「深空/星蓝」灌进界面；
2. 在 `html` 上挂一层**全屏场景画布**（`#dsh-ink-scene`，`z-index:-1`、`pointer-events:none`），山水/银河从所有面板底下透上来；
3. 用 `slots` 顶掉侧栏品牌位（印章 + 题字）、在「设置 → 通用」里加一行开关。

**没有构建链**：`lib/client.js` 就是最终产物，手写成 DSH 的 lazy-CJS bundle 形态，改完保存即生效。

## 二、两套皮肤

| | 山水 · 溪山清晓 | 银河 · 星河渡 |
| --- | --- | --- |
| 浅色 | 宣纸晨岚（绢本淡设色 + 朱砂引首） | 暮色深空 |
| 深色 | 夜山浓墨（月下松崖一叶乌篷） | 子夜银河（真实暗尘丝缕） |
| 字体 | 正文宋体、标题楷体 | 无衬线深空风 |
| 画面 | 生成式 SVG（宋画构图）→ 烘焙位图 2560×1440 | ESO/S. Brunier 全景照片裁切调色 |
| 标注 | 竖排题字 + 收藏印 | 太阳系 / 地球（放大镜） |
| 天气 | **跟着当地实时天气换天象**（晴 / 阴 / 雨 / 雪），雨雪有下落动画 | 不参与 |
| 取景 | **三套可切**：溪山清晓 / 万壑松风 / 潇湘烟岚 | 不参与 |

三套取景，设置 → 通用 里切换（同一张画的三种看法）：

| 溪山清晓 · 平远 | 万壑松风 · 高远 |
| --- | --- |
| ![溪山清晓](docs/preview-light.webp) | ![万壑松风](docs/view-taihang.webp) |

| 潇湘烟岚 · 深远 |
| --- |
| ![潇湘烟岚](docs/view-fuchun.webp) |

| 山水 · 浅色（晴） | 山水 · 深色（晴） |
| --- | --- |
| ![晨岚](docs/preview-light.webp) | ![夜山](docs/preview-dark.webp) |

同一条溪山，天变了画面就变（离线预览页 `&weather=wet|cloud|snow` 强制天象）：

| 阴 · 浅色 | 雨 · 浅色 |
| --- | --- |
| ![阴](docs/weather-cloud-light.webp) | ![雨](docs/weather-wet-light.webp) |

| 雪 · 深色 |
| --- |
| ![雪](docs/weather-snow-dark.webp) |

| 银河 · 浅色 | 银河 · 深色 |
| --- | --- |
| ![暮色深空](docs/hero-galaxy-light.webp) | ![子夜银河](docs/hero-galaxy.webp) |

「原皮肤」永远是一键可回：插件把所有改动都放在可撤销的层里，切回原皮肤后 DSH 逐像素回到出厂状态（场景、令牌层、品牌位、外壳标记全部清零）。

### 更多截图

| 设置 → 通用 里的开关行 | 账户弹层（0.2.2 修复后） |
| --- | --- |
| ![设置行](docs/settings-row.webp) | ![弹层](docs/popover-menu.webp) |

| 银河 · 浅色（离线预览页） | 银河 · 深色（离线预览页） |
| --- | --- |
| ![预览·暮色](docs/preview-galaxy-light.webp) | ![预览·子夜](docs/preview-galaxy-dark.webp) |

| 设置面板 · 浅色 | 设置面板 · 深色 |
| --- | --- |
| ![设置浅色](docs/settings-real-light.webp) | ![设置深色](docs/settings-real-dark.webp) |

## 三、安装

需要：DSH 桌面版（web 前端）+ Node.js ≥ 20 + pnpm。

### 方式 A：直接从 GitHub 装（推荐）

DSH 的 profile 由 loader 管理，`dsh plugin add` 在 `desktop` profile 上会被拒绝，
所以直接在该 profile 目录里用 pnpm 装，再把包装进 `dsh.profile.bundles`：

```bash
cd "$DSH_HOME/profiles/desktop"          # Windows 默认 %USERPROFILE%\AppData\Roaming\dsh 之外，看你的安装
pnpm add "github:devwangxiaogang/dsh-ink-landscape#v0.5.1"
```

然后编辑同一个 `package.json`，在 `dsh.profile.bundles` 末尾加一行（**这一步不能少**，
loader 只会挂载列在这个数组里的包）：

```jsonc
"dsh": { "profile": { "bundles": [ /* … */, "dsh-ink-landscape" ] } }
```

**重启 DSH**，插件就出现在「设置 → 通用 → 皮肤主题」。

`profiles/web`（`dsh web` 用的那一份）同理，把目录换成 `profiles/web` 即可 —— 两个 profile 各有一份
依赖，想让两边都换皮肤就都装一次。

升级：把 `#v0.5.1` 换成新 tag 再 `pnpm add` 一次即可（或用 `pnpm update dsh-ink-landscape`）。
只改 `lib/client.js` 这类运行时文件不必重启（宿主每次请求都读盘）；换 tag、改 `package.json` 才需要。

### 方式 B：克隆到本地再 link（改代码时用）

```bash
git clone https://github.com/devwangxiaogang/dsh-ink-landscape.git
cd dsh-ink-landscape
node tools/profile-link.mjs install --profile desktop
```

`install` 做的事全部可逆（会自动备份 `package.json`）：

1. 在 profile 的 `dependencies` 里加 `"dsh-ink-landscape": "link:<本仓库路径>"`；
2. 在 `dsh.profile.bundles` 里追加 `dsh-ink-landscape`；
3. 建 `node_modules/dsh-ink-landscape` 目录联接。

改 `lib/client.js` 保存即生效（宿主每次请求都读盘），只有改 `package.json` / 换包才需要重启。

### 卸载

```bash
cd "$DSH_HOME/profiles/desktop"
pnpm remove dsh-ink-landscape          # 方式 A
node tools/profile-link.mjs uninstall --profile desktop   # 方式 B
```

两种方式都记得把 `dsh.profile.bundles` 里那一行删掉（脚本会自动删，手动装的要自己删），
然后重启 DSH。皮肤卸载后 DSH 完全回到出厂外观，不留任何痕迹。

<details>
<summary>手动安装（不跑脚本、不联网）</summary>

把仓库下载/解压到任意目录，然后：

```jsonc
// %DSH_HOME%/profiles/<profile>/package.json
{
  "dependencies": {
    "dsh-ink-landscape": "link:D:/path/to/dsh-ink-landscape"
  },
  "dsh": {
    "profile": {
      "bundles": [/* … 其它插件 … */, "dsh-ink-landscape"]
    }
  }
}
```

再建联接（Windows，管理员或开发者模式）：

```powershell
New-Item -ItemType Junction `
  -Path "$env:DSH_HOME\profiles\desktop\node_modules\dsh-ink-landscape" `
  -Target "D:\path\to\dsh-ink-landscape"
```

</details>

## 四、使用

* **切换皮肤**：设置 → 通用 → 皮肤主题 → `原皮肤 / 山水 / 银河`。
* **动效开关**：同一行右侧的圆点（默认开）。关掉只留静态画面；系统设了「减少动态效果」时自动压掉。
* **跟随明暗**：皮肤自己组两套令牌（light / dark），DSH 切明暗时画面与配色一起换，不需要重新选皮肤。
* **偏好存放**：`localStorage` 的 `dsh-ink-landscape:skin` 与 `:motion`，不写入 DSH 设置，不会和主题设置打架。
* **实时天气**（0.3.0 起，只作用于山水）：同一行下方多一条天气设置 —— 开关 + 「城市」输入框（留空则按系统时区猜）。
  左边那行小字说明画面从哪来：
  * `晴 · 上海 · 刚更新` —— 刚取到的实况；`雨 · 杭州 · 缓存` —— 这次没连上，用上次的快照；
  * `正在取天气…` / `取不到天气 · 保持晴天` / `省流量模式 · 不联网` / `关 · 底图固定为晴天` —— 其余四种。
* **它往外发什么**：只有纬经度（填了城市的话，多一次城市名查询）。Open-Meteo 免费、免 key、免账号，
  请求不带 cookie，也不含任何本机信息。不想联网就把这个开关关掉 —— 画面固定晴天，其余功能照常。

## 五、天气怎么驱动画面

选了山水、天气开关打开时，画面每天象一张图，切换是 1.5 s 的交叉淡入：

| 天象 | 判据（WMO weather code 为主，云量为辅） | 画面 | 动画 |
| --- | --- | --- | --- |
| 晴 `clear` | 0/1 且云量 < 55% | 日/月当空，远山清晰，宣纸暖白 | 云岚缓慢平移（42 s / 26 s） |
| 阴 `cloud` | 2/3、45/48，或云量 ≥ 55% | 日/月淡去（`--ink-sun-o: .32`），雾带加浓 | 同上 + 雾层呼吸 |
| 雨 `wet` | 51–67、80–82、95–99 | 天光压暗、山脊转冷、云气最重 | 雨丝两层反向滚落（1.9 s / 3.1 s），密度随降水量 |
| 雪 `snow` | 71–77、85/86 | 纸色发白、远山褪成淡墨、日/月几乎隐去 | 雪片两层错速飘落（7 s / 11 s） |

* **连续量也参与**：云量决定雾的浓度（`--ink-veil-o`），降水量决定雨雪密度与速度（三档），风速再叠一层（`--ink-wx-scale`）。
* **取数**：Open-Meteo `current` 接口，无需 key；12 min TTL，失败静默用上一次快照（`stale`），90 s 后重试；`navigator.connection.saveData` 时直接不联网，只用缓存。
* **定位**：城市输入框 → Open-Meteo geocoding（结果缓存 30 天）→ 留空则用 `Intl` 时区查表（22 个城市）→ 认不出落上海。
* **失败即回退**：请求失败、字段缺失、`prefers-reduced-motion`、关掉动效开关 —— 任何一种都退回静态底图，画面不会空。


## 六、实现要点（踩过的坑）

### 为什么不用 `ctx.theme.register()`

注册自定义主题会把偏好 id 写进设置 scope，而 scope 只认自己那份合法 id 列表，`adopt()` 一到就把它改回去 —— 在当前版本无法常驻。
`theme.overrideTokens(source, { light, dark })` 是官方给的**叠加层**：不写偏好、不影响用户自己的主题选择、跟随 `theme/change` 重算。所以皮肤是「跟着明暗走的叠加层」，而不是「抢走主题设置」。

### 为什么全屏底色是半透明的

shell 把 `--dsw-alias-bg-base` 画在**四层**全屏元素上（`body` → frame → root → tabHost），合成不透明度 = `1-(1-a)^4`：

| alpha | 合成 | 观感 |
| --- | --- | --- |
| 0.87 | 1.00 | 画面完全看不见（出厂值） |
| 0.24 | 0.67 | 夜色里山影若隐若现 |
| 0.12 | 0.40 | 宣纸上淡墨远山（浅色默认） |
| 0.20 | 0.59 | 夜色里山影更沉（深色默认） |

**沉浸感只留给画布，不留给正文**：对话框、设置面板、菜单另走近乎不透明的纸/玻璃层，遮罩也提到 0.40/0.56，正文永远读得清。

### 弹层与外壳要单独上色

* 弹出菜单的材质读 `--dsw-menu-surface-fill`（`--dsw-specific-menu` 只是它的别名）。只覆盖后者，浅色档会露出出厂的 `rgba(252,253,254,0.7)`，深空底上冒出一块白。
* 侧栏与顶栏是 shell 自己的 `div` / `header`，类名是 CSS-module 哈希，没有 `data-*`。所以运行时找到 `[data-sidebar-scrollport]` 的父元素与 `[data-window-drag="true"]`，打上 `data-ink-sidebar` / `data-ink-header`，再叠竖向 wash、边缘 hairline、天头的品牌色细线。

### 画面为什么是位图

山水画稿里有 24 处 SVG 滤镜（三条 `feTurbulence` + `feDisplacementMap` 铺满整幅山脊、11 个雾形模糊），每次加载都要在主线程重算、是首屏卡顿的主因。发布形态改成「绘图期烘焙、运行期只解码」：

```bash
node tools/bake-art.mjs views   # 三套取景 × 8 天象 = 24 张
node tools/bake-art.mjs moods   # art/scene.svg → lib/assets/scene-{clear,cloud,wet,snow}-{light,dark}.webp（8 张）
node tools/bake-art.mjs tiles   # 三张星尘瓦片
node tools/bake-art.mjs all     # 上面全部
node tools/bake-photo.mjs all   # art/galaxy-photo.html → lib/assets/galaxy-{light,dark}.webp
```

**为什么瓦片不用位图**：雨雪瓦片试过烘焙 WebP —— 1024² 的透明细线在 Chromium 的截图编码下几乎不做有损压缩，`quality=1` 仍有 142 KB，比一整张山水底图还大。改成运行时拼一张内联 SVG（512²、确定性 PRNG、九宫格回卷保证平铺），矢量不受 DPR 影响，光栅一次后由合成器平移，体积只存在于内存里。

调色板在 `art/scene.css`，一天象一块（`html[data-ink-skin="wet-dark"]` …）；`--ink-sun-o` 决定日/月盘的可见度，`--ink-cloud-wisp/h1..h3/n1..n3`、`--ink-hush-1..5` 控制云丝与雪意 —— 这些在烘焙时就被算进像素。

### 石分三面：阴阳向背是算出来的，不是画的

山体的轮廓是手绘的（画意、留白、气口都在那里），但**哪一侧该暗**取决于真实坡向，手绘给不出来。

`tools/terrain-lit.mjs` 从 AWS Open Data 的 Terrarium 高程瓦片（公有领域、免 key）算沿山脊的东西向梯度：

```bash
node tools/terrain-lit.mjs --layer mid --preset taihang
# → 96 个采样的「明度权重」：1 = 向阳（留白），0 = 背阴（积墨）
```

实测太行 36.75N 113.2E 这一段：**12 段里 11 段背阴**（山体朝东、背对西来光）。这不是噪声而是地形事实 —— 那段是太行东麓的迎风陡坡。

于是画稿里不是「随机撒点」，而是沿山脊叠一层**向下渐隐的墨**（`ink-gShade` / `ink-gShadeNear`），由 `clip-path` 限制在山体内。这就是水墨的「积墨」——山脊处一遍遍加深，山脚化进雾里，而不是一次填满平涂。

结果：轮廓一行未动，山的体积感来自真实坡向。近山用更浓的一档（`--ink-shade` 0.42 → 0.07），中景收一半（0.17 → 0.025），维持「近浓远淡」。

> 顺便记录一条**走不通的路**：试过直接用 DEM 天际线替换手绘轮廓（同一套模板 + 占位符，做了三层取景、坡向皴法 7116 笔、山体着色），A/B 对比后放弃 —— 真实地平线在 1600:900 的画幅里偏平（那段是台地不是山水），而皴法笔触密度一高像刮痕、一低像浮萍。结论是：**真实数据该用来决定「明暗」，不该用来决定「轮廓」**。


### 动效怎么做到不卡

全部只动 `transform` / `opacity`（合成器线程），零 `filter`、零 canvas、零 `requestAnimationFrame`：

| 层 | 动作 | 周期 |
| --- | --- | --- |
| 星尘·远 | `translate3d` 漂移 | 340 s |
| 星尘·近 | 反向漂移 | 190 s |
| 闪烁层 | 整层 `opacity` 呼吸 | 11 s |
| 流星 ×2 | 斜向流光，错开 | 13 s / 19 s |
| 山水云岚 | 两幅山体缓慢平移 + 雾带呼吸 | 42 s / 26 s |
| 天象切换 | 两层 `.ink-art` 交叉淡入（`opacity`），淡完把旧层瞬间清零 | 1.5 s，事件驱动 |
| 雨丝 · 近 / 远 | `translate3d` 整层滚落（同一个瓦片，错速） | 1.5 s / 2.6 s |
| 雪片 · 近 / 远 | 同上，方向略斜 | 7 s / 11 s |
修过的两处每帧开销：流星原来用 `filter: drop-shadow`（每帧重算滤镜）→ 把光晕画进第二层渐变；闪烁层加 `translate3d` 单独提层。

## 七、性能实测

无头 Edge（1680×1000，`tools/perf.mjs`，银河 + 动效全开）：

| 指标 | 结果 |
| --- | --- |
| 首屏长任务 | 1 次 65 ms（照片解码 + 首绘；Script 仅 15 ms） |
| 空闲 3 s 主线程 `TaskDuration` | 5–7 ms（≈2 ms/s） |
| Layout / 样式重算 | 0 / 3 次 |
| 运行时滤镜 | 0 |
| 运行时 SVG 节点 | 3（三个圆环，避免方角化） |
| 样式表 `<style>` | 1 |
| 场景挂载时机 | 首次同步挂载（与皮肤一起出现在第一帧），切换时才让帧 |

### 天气层加了多少

雨雪全开（离线预览页 1440×900，`weather=wet`，`tools/perf.mjs`）：

| 指标 | 结果 |
| --- | --- |
| 空闲 3 s 主线程 `TaskDuration` | 3–7 ms（≈1–2 ms/s，与静态画面同量级） |
| 运行时滤镜 / canvas / `requestAnimationFrame` | 0 / 0 / 0 |
| 新增网络请求 | 每 12 min 一次 JSON（约 0.5 KB）；瓦片 **0 B**（内联 SVG，不入网络） |
| 新增首屏位图 | 只有当前天象那一张（27–46 KB），其余 7 张按 `prefetch` 在后面预热 |

动画全部是 `transform` / `opacity`，且降水容器比视口高 512 px（正好一个瓦片），`from` 与 `to` 是同一帧，循环处无接缝、不需要 JS 参与。

### 启动为什么快 / 曾经慢在哪

`tools/startup-perf.mjs` 在真实 host 里量「从导航到皮肤可见」的每个里程碑（脚本注入的观测器比应用脚本更早运行）：

| 里程碑（点号后为实测 ms，warm） | 0.2.3 | 0.2.4 |
| --- | --- | --- |
| DOMContentLoaded | 148 | 137 |
| 皮肤样式注入（`apply()` 完成） | 369 | 317 |
| 场景挂载（画面出现） | **829** | **317** |
| 首屏下载的位图（银河深色档） | 159 + 226 KB | **97 KB** |

三处改动，都是「把不属于首屏的东西从首屏挪开」：

1. **首挂不再等空闲**。原来一律 `requestAnimationFrame` → `requestIdleCallback(fn, { timeout: 900 })`，本意是别打断首帧；实测启动时 shell 自己有一段 ~400 ms 的长任务，让帧的结果是皮肤排在它后面，用户先看到一瞬没有皮肤的界面（晚约 420 ms）。建一层 11 个 div 很便宜，首挂就同步做掉，切皮肤时才让帧。
2. **另一档色调的图不再抢带宽**。原来挂载后立刻在空闲时预热「浅色/深色」另一张图（226 KB），等于首屏多下一份。现在推迟到启动 4 s 之后再预热（省流量模式下干脆不预热），第一次翻色调最多等一次下载。
3. **银河底图重新烘焙到 2048×1152 / q76**。2560×1440 在 1680×1000 的窗口里本来就是下采样，降到 2048 后 159→97 KB、226→139 KB，解码面积 -36%，观感无差别（`background-size: cover`，仍然是缩小）。

## 八、目录结构

```
dsh-ink-landscape/
├─ package.json            # dsh.client（platform: web, immediately）+ dsh.bundle.patch
├─ cordis.patch.yml        # 只 insert 自己一行
├─ lib/
│  ├─ index.js             # 宿主半：空 apply（让 loader 认这个包）
│  ├─ client.js            # 客户端半：唯一需要维护的脚本（手写 lazy-CJS bundle）
│  └─ assets/              # 烘焙好的位图（山水 8 张 · 天象×明暗 / 银河 2 张 / 星尘 3 张）
├─ art/                    # 画稿工作区：scene.svg、views.mjs（三套取景）、galaxy-*、调色板
├─ preview/                # 离线预览页（伪造 shell + 真实令牌，可脱离 DSH 调画面）
└─ tools/                  # 烘焙、截图、性能探针、profile 接入
```

## 九、开发

```bash
node tools/serve.mjs 54777
# → http://127.0.0.1:54777/preview/index.html?family=ink&scheme=dark
#   右下角的三选一开关等价于设置里那一行；改 client.js 刷新即可，不用重启 DSH
#   加 &weather=clear|cloud|wet|snow 钉一档天象（截图/回归用），&weather=live 回到真实天气
```

| 脚本 | 用途 |
| --- | --- |
| `tools/profile-link.mjs` | 接入 / 卸载 / 查看 profile 安装状态（写 package.json、bundles、junction，自动备份） |
| `tools/bake-art.mjs` | 烘焙山水底图与星尘瓦片：`moods`（8 张天象）/ `tiles` / `all` |
| `tools/terrain-ridge.mjs` | 从 Terrarium 高程瓦片提取真实山脊（`probe` 看起伏、`ridge` 出路径），用于取景比对 |
| `tools/view-render.mjs` | 把 scene.svg 按取景方案变换（viewBox / 藏舟日 / 雾墨系数），不动手绘几何 |
| `tools/terrain-lit.mjs` | 由 DEM 坡向算山体阴阳向背，驱动画稿里的「石分三面」积墨 |
| `tools/bake-photo.mjs` | 烘焙银河底图：把 ESO 照片按 `art/galaxy-photo.html` 的裁切调色渲染成 WebP |
| `tools/shot.mjs` | CDP 无头截图：`node tools/shot.mjs <url> <out.png> [waitMs] [w] [h] [light\|dark]` |
| `tools/shot-skin.mjs` | 给真实 shell 预置皮肤后截图 |
| `tools/probe-overlay.mjs` | 真实 shell 里「预置皮肤 → 执行动作 → 截图 + 回显可疑底色」（查发白/漏色特别有效） |
| `tools/probe-settings.mjs` | 打开设置并度量弹层底色、遮罩、稳定钩子、我们那一行是否渲染 |
| `tools/perf.mjs` | 首屏体检：boot marks / long tasks / 空闲增量 / 场景自省 |
| `tools/startup-perf.mjs` | 真实 host 的启动体检：冷/热两轮，量「样式注入 → 场景挂载」各里程碑与首屏位图字节 |
| `tools/probe-file.mjs` | 对本地页面求值并回显 console / 异常 |

截图与探针都走 **headless Edge + CDP**，不需要 playwright（Windows 上 Edge 是系统自带的）。

## 十、素材与许可

* **代码**：[MIT](LICENSE)。
* **银河底图**：ESO/S. Brunier *The Milky Way panorama*（[eso0932a](https://www.eso.org/public/images/eso0932a/)），**CC BY 4.0**，本仓库对其做了裁切、旋转、调色与重编码（可复现于 `art/galaxy-photo.html`）。署名 `ESO / S. Brunier · CC BY 4.0` 常驻画面左下角，不可关闭；二次分发请保留。
* **山水底图与星尘瓦片**：本仓库原创（`art/scene.svg` + `art/galaxy-gen.mjs`），随代码 MIT。
* 本仓库**不打包**任何字体，只声明字体族；缺字体时回落到系统 `serif`。

细节与替换素材的步骤见 [NOTICE.md](NOTICE.md)。

## 十一、兼容性

* 针对 **DSH desktop（web 前端）** 编写，`platform: "web"`；宿主半是空实现，所以不影响任何 host 侧能力。
* 只依赖 DSH 的公开客户端接口：`theme.overrideTokens` / `theme.getTheme` / `theme/change` / `slots.register` / `slots.inject`。
* 令牌名与 `data-*` 钩子取自当前版本的外壳；DSH 改版后若某处漏色，用 `tools/probe-overlay.mjs` 一跑就能定位。

## 十二、更新日志

**0.5.1** · 实况天气开关修复

* 关闭实况天气或离开山水皮肤时，取消正在进行的城市查询和天气请求；迟到的响应不再写入缓存或安排重试。
* 重新开启实况天气后可正常刷新。本次未修改画作。

**0.5.0** · 《溪山清晓》

* 换的不是配色，是画：整幅重制为**绢本淡设色**的宋画式构图 —— 绢底、骨线、皴法（近崖斧劈、中景披麻、远山米点）、苔点、松针、界画水亭、飞瀑、乌篷、飞鸟、芦苇、收藏印。画面仍是“一张图”，但笔触与层次是新的。
* 生成式流程：`art/song/spec.mjs`（构图/物件/种子）→ `tools/gen-song-scene.mjs` → `art/scene.svg`（可重跑、确定性）→ `tools/bake-art.mjs` 烘焙 24 张 WebP（2560×1440，单张 62–140 KB）。
* 三套取景更名并重取景：**溪山清晓**（平远，全幅）／**万壑松风**（高远，推近右崖松亭）／**潇湘烟岚**（深远，拉远、雾更浓）。
* 题跋升级：正文“溪山清曉　煙嵐出沒”，加引首章“清曉”、名章“溪山”、纪年“丙午冬月”。
* 设置行的“皮肤主题”仍是三档（原皮肤 / 山水 / 银河）+ 三取景 + 动效开关；注册顺序提到最前（order 5），避免行落在列表底部看不见。
* 底图命名不变：`scene-<view>-<mood>-<tone>.webp`，`ART_VERSION` 0.5.0 随版本递增，旧缓存按新 URL 失效。
* 文档配图仍为 0.4.x 截图，下一版补拍。

**0.4.1** · 设置行修复

* 修：0.4.0 的「皮肤主题」行在提示串里把 `夜山浓墨` / `宣纸晨岚` 写成了标识符（漏了引号），渲染到 `hints` 时抛 `ReferenceError`。DSH 的插槽错误边界会把这行判废并静默移除，表现就是 `设置 → 通用` 里整行消失，三档皮肤与动效开关都看不到。已补回引号，浅色 / 深色两种色调下渲染通过。
* 按约定 `ART_VERSION` 随版本号递增；底图内容未变，升级后按新 URL 重新取一次当前色调的底图。

**0.4.0** · 三套山水取景

* 山水从一套变成三套，设置 → 通用里切换：**溪山书斋**（平远，全幅，有舟有日）／**太行绝壁**（高远，推近 1.55×，无舟无日，雾薄墨重）／**富春烟岚**（深远，拉远 0.92×，雾浓，远山淡成一抹）。
* 三套是**同一张手绘骨头的三种看法**：取景框（viewBox）、雾厚薄、舟日有无、墨浓淡。不动一条手绘曲线 —— 试过两次用真实 DEM 天际线替换轮廓，都比手绘差（横纵比天然过扁，主峰只有单点）。
* 底图从 8 张变 24 张（3 取景 × 4 天象 × 2 色调，24.7–52.2 KB），但**首屏仍只下载当前那一张**。
* 换取景走与换天象相同的交叉淡入，不闪白。

**0.3.3** · 缓存

* 修：宿主给 `/plugins/**` 的响应头是 `immutable`、etag 又只是文件名，换版后浏览器会继续用上一年的旧底图。资源 URL 现在带 `?v=<版本>`（`ART_VERSION`），换版即换 URL，缓存自然失效。
* 其余与 0.3.2 一致：山体「石分三面」、天气驱动、运行时零改动。

**0.3.2** · 石分三面

* 山体加一层沿山脊向下渐隐的积墨（`ink-gShade` / `ink-gShadeNear`），轮廓未动、只加墨，山的体积感来自真实坡向。
* 新增 `tools/terrain-lit.mjs`：从 DEM 算东西向梯度 → 明度权重。实测太行取景 11/12 段背阴，据此定墨层的浓度档位（近浓远淡）。
* 新增 `tools/terrain-ridge.mjs`：高程瓦片取脊线 + 峰谷度量，用于给画稿挑选真实山体参照。
* 浏览器端零改动：`lib/client.js` 与 0.3.1 完全一致；8 张底图总体积 293 KB（原 296 KB）。
* 记录一条走不通的路：直接用 DEM 天际线替换手绘轮廓会更平，理由见「石分三面」一节末尾。

**0.3.1** · 文档与设置行

* 「设置 → 通用」的截图换成真正带天气行的那张；补上天气状态的读法和隐私说明。
* 安装命令、版本号对齐到当前 tag，补 `profiles/web` 的安装位置。
* 离线预览页修一个小 bug：`disabled: false` 被当字符串写进属性，输入框在预览里永远是禁用的样子。

**0.3.0** · 山水随实时天气换晴雨雪

* 晴 / 阴 / 雨 / 雪 × 明暗 = 8 张底图，仍是「绘图期烘焙、运行期只解码」，首屏只下当前那一张（27–46 KB）。
* 换天象 1.5 s 双层交叉淡入；雨雪是运行时内联 SVG 瓦片（512²、九宫格回卷、`translate3d` 两层视差）；云量推云气、降水定密度、风速改速度。运行时仍是零 filter / 零 canvas / 零常驻 rAF。
* 天象取自 Open-Meteo `current`（12 min TTL，失败回落缓存或晴天），城市 geocoding 缓存 30 天，留空按时区猜。
* 修：换城市时若上一次请求还在途，会被直接丢掉、白等到下一次 TTL —— 现在强制刷新掐掉旧请求，并用序号令牌作废它的回写。

**0.2.4** · 启动更快：场景随首帧出现（829 → 317 ms），首屏少下 226 KB，银河底图降到 2048×1152。

**0.2.3** · 支持直接从 GitHub 安装。

**0.2.2** · 账户弹层与设置面板的底色修正；皮肤行拆成三选一 + 动效开关。

## 十三、致谢

* [DeepSeek Harness](https://github.com/deepseek-ai) —— 插件与主题接口。
* [ESO](https://www.eso.org/) / Serge Brunier —— 那张让「星河」成立的全天照片。
* 山水部分的构图取自北宋「三远法」：高远、深远、平远各一层，留白处即水面。

---

如果这套皮肤让你的 DSH 顺眼了一点，欢迎点个 ⭐；想加自己的配色，改 `lib/client.js` 里的 `PALETTE` 即可。
