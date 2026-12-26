# 班级回忆册 · 2025 级 高三（3）班（静态展示版）

把腾讯文档《照片收集》里的 44 张照片，做成一个能逛、能筛、能自动放映、能下载原图的**纯静态**班级纪念册——整站是暗夜的「星空放映厅」：黑蓝夜空、星点闪烁、放映机与暖色光束，照片在其中像被点亮一样。

- **本期（第一期）**：只有展示，没有后端、没有上传。`dist/` 可以直接丢给任意静态托管。
- **第二期（规划）**：接后端（腾讯云资源包，倾向 CloudBase 云存储 + 云函数），开放上传、审核、下载；前端与数据模型按此预留。

## 本地预览

```bash
npm run all      # 生成派生图 + 字体子集 + 构建 dist/
npm run serve    # http://127.0.0.1:4173
```

不想开服务也可以直接双击 `dist/index.html`（页面不依赖 `fetch` 或 ES module）。

## 页面里有什么

1. **书眉 + 封面（星空放映厅）**：书眉、封面与照片带同处一块深夜星空背景（`.night`）；左侧乳白大标题「山水一程 / 后会仍有期」与红色按钮，左下是线稿**放映机**（SVG），镜头处有暖色光晕，一束暖光（`.hero-beam`，JS 按镜头与照片位置实时计算多边形）打向右侧**略微倾斜（-2.2°）**的封面照片；照片带纸边相框、暖色泛光，左上角保留全站唯一一条胶带。星点、光束呼吸、镜头光晕都有轻微动画，减弱动效时全部关闭。
2. **「正在放映」**：同一片星空下的双排自动滚动照片带（不再切换成另一块底色），悬停暂停，可手动暂停/播放，点任意照片开灯箱。
3. **照片墙**：延续夜空调色（深蓝黑星空底 + 浅色文字 + 金色章节标签 + 暗角投影）的 CSS columns 瀑布流（4/3/2 列），按 6 个章节筛选（教室 / 运动会 / 晚会 / 劳动实践 / 毕业 / 其他），筛选状态写入 `?chapter=`，刷新或分享链接可恢复。
4. **灯箱**：深蓝黑底 `<dialog>` 大图，键盘 `←/→/Esc`、空格、触摸左右滑、点背景关闭，下载原图（`originals/`），`自动放映`（5 秒一张，Ken Burns 慢推近、进度刻度、暂停/继续、停在最后一张并提供重播）。
5. **尾声**：手写体「未完待续」+ 上传功能筹备说明 + 隐私提示，同样落在星空夜色上。

## 目录结构

```
class-memory/
├─ content/                  # ★ 内容都在这里，改内容不用碰代码
│  ├─ site.json              # 班级、标题、尾声文案、主图 id、自动放映间隔
│  ├─ chapters.json          # 6 个章节：slug / 编号 / 名称 / 英文 / 简介
│  ├─ photos.json            # 照片清单：id / raw / chapter / hidden
│  └─ sources.txt            # 腾讯文档里的 47 个原图地址（去重后 44 张可见）
├─ raw/                      # 从腾讯文档下载的原图（gitignored，不部署）
├─ assets/
│  ├─ fonts/                 # 裁剪后的 woff2（生成物，gitignored）
│  └─ photo-meta.json        # 派生图清单（生成物，gitignored）
├─ vendor/                   # 本地自托管：gsap / ScrollTrigger / Flip / lenis（已提交）
├─ src/
│  ├─ index.html             # 模板（{{TOKEN}} 占位，构建时填）
│  ├─ css/main.css           # 全部样式
│  └─ js/app.js              # 全部交互（经典脚本 IIFE，无框架）
├─ scripts/
│  ├─ fetch_photos.py        # 按 sources.txt 下载原图（带 Referer）
│  ├─ prepare_assets.py      # 去 EXIF 原图 + 480/960/1600 WebP + LQIP + photo-meta.json
│  ├─ subset_fonts.py        # 按实际用字裁剪 4 个字体文件（总量 ≤ 600KB）
│  ├─ copy_vendor.mjs        # 从全局 npm 拷 GSAP/Lenis 到 vendor/
│  ├─ build.mjs              # 组装 dist/（渲染 HTML、写 data/photos.js、拷贝静态资源）
│  └─ serve.mjs              # 本地静态服务器（测试也用它）
├─ tests/                    # node:test 测试（内容/资产/构建 + Playwright 端到端）
├─ dist/                     # 构建产物：整个目录就是可部署的网站（gitignored）
├─ reports/screenshots/      # 验收截图（gitignored）
└─ docs/superpowers/         # 设计文档与实施计划
```

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run fetch` | 重新从腾讯文档下载原图到 `raw/`（需要网络；`Referer: https://docs.qq.com/` 才能取到原图） |
| `npm run assets` | 生成去 EXIF 原图（`dist/originals/`）与三档 WebP、LQIP、`assets/photo-meta.json` |
| `npm run fonts` | 按当前文案/模板重新裁剪字体子集到 `assets/fonts/` |
| `npm run vendor` | 从全局 npm 重新拷贝 GSAP/Lenis（`npm i -g gsap@3.15.0 lenis@1.3.25`） |
| `npm run build` | 只做组装：`dist/index.html`、`dist/data/photos.js`、拷贝 css/js/字体/vendor |
| `npm run all` | `assets` → `fonts` → `build`（日常改完内容跑这一条） |
| `npm run serve` | 预览 `dist/`，默认 `http://127.0.0.1:4173` |
| `npm test` | 跑全部测试（需先用 `npm run all` 构建过） |

> **改了任何文案、章节名或照片数量后，必须重跑 `npm run fonts`（或直接 `npm run all`）**，否则新出现的汉字不在字体子集里，会退回系统字体。

## 怎么改内容

### `content/site.json`

| 字段 | 含义 |
|---|---|
| `class_name` / `year` | 班级与年级，显示在书眉、封面元信息、页脚 |
| `issue` | 刊号（书眉与页脚） |
| `title_lines` | 封面主标题两行（数组，两行） |
| `subtitle` | 封面副标题（手写体） |
| `hero_photo` | 封面主图对应的照片 `id`（如 `p01`） |
| `ending_title` / `ending_text` / `ending_notice` | 尾声文案；`ending_text` 里的 `{count}` 会替换成照片总数 |
| `privacy_note` | 页脚隐私提示 |
| `autoplay_ms` | 自动放映每张停留毫秒数，默认 5000 |

### `content/chapters.json`

6 个章节的顺序、编号、名称、英文小标、简介（`blurb` 目前只在数据里，不显示在页面上）。`slug` 用于 `photos.json` 与 URL 参数 `?chapter=`，不要随意改。

### `content/photos.json`

```json
{ "id": "p01", "raw": "raw/doc-11.png", "chapter": "graduation", "hidden": false }
```

- `id`：`p` + 两位数字，唯一。它会进 `dist/data/photos.js`，也是第二期上传接口的主键。
- `raw`：`raw/` 下的原图文件名。
- `chapter`：必须是 `chapters.json` 里的 `slug`。
- `hidden`：`true` 的照片不展示、不生成派生图，但保留在清单里（用于重复图，比如 `doc-20`、`doc-43` 与主图 `p01` 是同一张，`doc-40` 与 `p36` 近乎连拍重复）。
- **数组顺序 = 照片墙顺序 = 灯箱顺序**；页面上的 `NO.01…` 按可见照片顺序自动编号，不要手写编号。
- **照片不配文字描述**（2026-12-26 决定）：卡片只显示 `NO.xx + 章节名`；`alt` 由构建生成中性文本「回忆册照片 NO.xx · 章节」。

**新增一张照片**：把图片放进 `raw/` → 在 `photos.json` 追加一条（或复用已隐藏条目）→ `npm run all` → 跑 `npm test`。
**调顺序**：调整 `photos.json` 里可见条目的先后 → `npm run all`。
**隐藏某张**：把它的 `hidden` 改成 `true` → `npm run all`。

### 照片处理约定

- 原图下载到 `dist/originals/<id>.<ext>`；若原图带 EXIF 会重编码去掉（不泄露拍摄设备/GPS），没有 EXIF 则原样拷贝。
- 派生 WebP：`<id>-480.webp`（总有）、`<id>-960.webp`（原宽 > 480 时）、`<id>-1600.webp`（原宽 > 960 时），不放大；LQIP 是 24px 宽的 WebP data URI。
- 原图宽 < 500px 的小图标记为 `small`，卡片显示宽度限制为 `原宽 / 1.25`，避免糊。

### 字体

- 思源宋体 Heavy（`cm-serif-heavy.woff2`，封面/章节大标题）
- 思源黑体 Regular / Bold（`cm-sans-regular.woff2` / `cm-sans-bold.woff2`，界面与正文）
- 霞鹜文楷 Regular（`cm-hand-regular.woff2`，副标题、尾声标题与文字）

源字体来自 `E:\OpenCode\fonts\`；子集由 `scripts/subset_fonts.py` 生成，四个文件合计必须 ≤ 600KB（约 176KB）。

## 设计与技术要点

- **风格**：整站一场「星空放映厅」——深夜蓝黑底（`#070B16`）+ 程序生成的双层星点平铺图（CSS data-URI SVG，`.night` 与 `main` 共用 `--stars-a / --stars-b`）+ 几颗闪烁亮星 + 轻微胶片颗粒（`body::before`）；开场是线稿放映机与暖色光束照亮倾斜的封面照片，往下的「正在放映」照片带、照片墙、尾声、页脚都留在同一片夜空下，照片像被点亮一样浮在星点上。
- **暗色令牌**：正文 `--ink #F3EEE5`、次级 `--ink-muted #A9A294`（对夜空对比度 > 7:1）、红色填充 `--accent #C4453A`（白字对比 4.9:1）、暗色上的红色文字/链接 `--accent-text #E5796B`（6.8:1）、章节与点缀金 `--gold #C8A15A`（7.5:1）；`color-scheme: dark`；焦点轮廓改用金色。封面照片保留暖白相纸边（受光的「幕布」），其余全部暗色。全站只有封面一处胶带。
- **零外部请求**：字体、GSAP 3.15、Lenis 1.3、图片全部同源；不加载 Google Fonts、统计脚本或任何第三方资源。
- **渐进增强**：页面文字与章节在构建期直出；无 JS 时封面、尾声、`<noscript>` 相册仍可见；vendor 脚本被拦截时照片墙/灯箱照常工作（`app.js` 对每个库都做存在性判断）。
- **动效**：GSAP 封面入场、ScrollTrigger 卡片与标题滚动显现、Flip 筛选重排、Lenis 平滑滚动（滚动锚点）。`prefers-reduced-motion: reduce` 时不初始化 Lenis/入场/Ken Burns，照片带默认暂停但可手动播放。
- **可访问性**：语义化结构、Skip link、全部控件可键盘操作、44px 触控目标、灯箱焦点圈定与关闭后焦点归还、`aria-pressed`/`aria-live`、对比度达标。
- **性能**：首屏只加载封面主图（带 preload 与 `fetchpriority="high"`），其余图片 `loading="lazy"` + `srcset` + LQIP 占位 + 固定宽高防抖动。
- **照片带**：CSS `@keyframes` 无限循环（A 排左移、B 排右移且序列错开一半），JS 只按宽度计算时长（速度约 38px/s，最低 60s 一圈）与暂停状态；悬停/聚焦暂停由 CSS 完成。

## 测试

```bash
npm run all
npm test
```

- 内容/资产/构建（`node:test`）：`tests/pipeline.test.mjs`、`tests/content.test.mjs`、`tests/assets.test.mjs`、`tests/build.test.mjs`。
- 浏览器端到端（Playwright Chromium）：`tests/e2e-hero.test.mjs`（星空放映厅封面：`.night` 包裹范围、放映机位置、光束多边形对准镜头与照片、倾斜角度、减弱动效、无 JS 兜底）、`e2e-gallery.test.mjs`、`e2e-film.test.mjs`、`e2e-lightbox.test.mjs`、`e2e-autoplay.test.mjs`、`e2e-motion.test.mjs`、`e2e-responsive.test.mjs`（会把 4 个宽度的截图写到 `reports/screenshots/`）。
- Playwright 复用本机已有安装：默认 `E:/OpenCode/projects/prompt-party/node_modules/playwright`；换机器时设环境变量 `PLAYWRIGHT_PATH`，或在项目里 `npm i -D playwright`。

## 部署

1. `npm run all && npm test` 全绿。
2. 把 **`dist/` 整个目录** 上传到任意静态托管即可（无服务端、无环境变量、无重写规则；所有资源都是相对路径，放在子目录下也能跑）：
   - Cloudflare Workers Static Assets / Pages（需绑自有域名，国内访问才稳）；
   - 腾讯云 CloudBase 静态网站托管 / EdgeOne Pages（腾讯云资源包；国内节点 + 自定义域名需 ICP 备案）。
3. 页面已带 `<meta name="robots" content="noindex, nofollow">`；URL 不带追踪参数即可在班级群里小范围分享。

### GitHub Pages（当前先用这个）

- 线上地址：<https://hhb-gif.github.io/class-memory/>
- 仓库：<https://github.com/hhb-gif/class-memory>（免费账号的 Pages 必须公开仓库；`main` 是源码，`gh-pages` 分支是 `dist/` 构建产物，页面从 `gh-pages` 根目录发布）。
- 重新发布（改完内容并 `npm run all && npm test` 之后）：

```powershell
# 1) 推源码（main）
git push origin main

# 2) 把新的 dist/ 推到 gh-pages 分支（用一个临时仓库，不污染 main）
$tmp = Join-Path $env:TEMP "class-memory-pages"
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Copy-Item -Recurse dist $tmp
git -C $tmp init -b gh-pages
git -C $tmp add -A
git -C $tmp -c user.name="hhb-gif" -c user.email="15293421255@163.com" commit -m "deploy: update site"
git -C $tmp push "git@github.com:hhb-gif/class-memory.git" gh-pages:gh-pages --force
Remove-Item -Recurse -Force $tmp
```

- 本机 `github.com:443` 的 HTTPS 连接会被重置，仓库 `origin` 因此用 SSH 地址，并在 `~/.ssh/config` 里把 `github.com` 指到 `ssh.github.com:443`（专用密钥 `~/.ssh/github_class_memory_ed25519`，已加到 GitHub 账号）。
- 注意：`gh-pages` 分支里的 `originals/`（62MB）与全部照片对任何能访问 GitHub 的人可见（免费账号的 Pages 必须公开仓库）；`github.io` 在中国大陆部分地区/运营商可能打不开或很慢、大文件下载会更慢，正式发给全班前建议先用多地测速（itdog）确认，必要时切到自有域名 / 国内托管（Cloudflare 或腾讯云 CloudBase）。

## 隐私与素材

- `raw/`、`dist/`、`assets/fonts/`、`assets/photo-meta.json`、`reports/` 均在 `.gitignore` 中：原图和构建产物不进 git。
- 照片来自班级公开收集文档，仅限同学之间留念；页脚有提示，未做登录保护（第二期可加班级口令/审核）。
- 下载的原图已去除 EXIF。

## 第二期衔接（备忘）

- 数据模型：`dist/data/photos.js` 的条目结构（`id,no,chapter,chapterNo,chapterName,alt,w,h,small,thumb,mid,large,lqip,original,ext,downloadName`）与 `photos.json` 对齐；上传接口返回新条目后可走同一套渲染。
- 建议后端：腾讯云 CloudBase（静态托管 + 云存储 + 云函数）或同等资源包；上传需要口令/班级验证、服务端压缩与派生（同规格 480/960/1600 WebP + 去 EXIF 原图）、人工确认或审核、删除入口。
- 上线后把 `content/site.json` 的 `ending_notice` 换成真实上传入口说明，并在灯箱/照片墙增加「上传照片」按钮。
- 样式、交互、测试（flake、灯箱、自动放映）全部可复用。

## 故障排查

| 现象 | 处理 |
|---|---|
| `build` 报 `missing assets/…` | 先 `npm run assets`；首次需 `npm run fetch` 下载原图 |
| `build` 报 vendor 缺失 | `npm i -g gsap@3.15.0 lenis@1.3.25 && npm run vendor` |
| 新增文案后部分汉字字体不对 | 重新 `npm run fonts`（或 `npm run all`） |
| `subset_fonts.py` 报超出 600KB | 精简 `content/` 里过长的文案，或减少章节简介字数 |
| 测试报找不到 Playwright | 设 `PLAYWRIGHT_PATH` 指向本机 `playwright` 包目录 |
| 腾讯文档原图下载 403 | 请求必须带 `Referer: https://docs.qq.com/`（`fetch_photos.py` 已带） |
