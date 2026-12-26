# 班级回忆网站 · 第一期（纯静态展示）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把腾讯文档《照片收集》里 47 张照片变成一本能逛、能筛、能自动放映、能下载原图的静态班级纪念册（毕业年刊风格）。

**Architecture:** 原生单页 `index.html` + `css/main.css` + `js/app.js`；内容数据与版式分离（`content/*.json`）；Python 负责取图/派生图/字体子集，Node 负责组装 `dist/` 并生成 `dist/data/photos.js`；GSAP + Lenis 从 `vendor/` 本地加载；页面文字与章节在构建期直出，照片墙/照片带/灯箱由 `app.js` 渐进增强。

**Tech Stack:** 原生 HTML/CSS/JS（ES2020，无框架）、Node 22（`node:test`、`node:vm`）、Playwright（E2E，复用 `E:/OpenCode/projects/prompt-party/node_modules/playwright`）、Python 3（PIL 13、fontTools 4.62 / `pyftsubset`）、GSAP 3.15.x、Lenis 1.3.x。

**Spec:** `E:\OpenCode\class-memory\docs\superpowers\specs\2026-12-26-class-memory-design.md`

## Global Constraints

- 项目根：`E:\OpenCode\class-memory\`；`git init` 于此目录（不进 `E:\OpenCode\projects\`）。
- 语言 zh-CN；`<html lang="zh-CN">`；`<meta name="robots" content="noindex, nofollow">`。
- 运行时外部请求 **0**：字体、JS、CSS、图片全部同源；禁止 Google Fonts / jsDelivr / 统计 / 任何 `http(s)` 资源引用（inline SVG 的 `xmlns="http://www.w3.org/2000/svg"` 不算资源引用）。
- 视觉令牌（逐字使用）：`--paper:#F3EEE5` `--paper-raised:#FBF8F2` `--ink:#1B1916` `--ink-muted:#6B6459` `--rule:#D8CFC0` `--accent:#B23A2E` `--accent-ink:#7E241C` `--green:#3F5A4A` `--film-bg:#1B1916` `--film-ink:#F3EEE5` `--gold:#C8A15A`；圆角 ≤ 2px；文字不压人脸；胶带全站只出现 1 处（封面主图左上角）。
- 字体：思源宋体 Heavy、思源黑体 Regular/Bold、霞鹜文楷 Regular 按实际用字裁 woff2（`assets/fonts/cm-serif-heavy.woff2`、`cm-sans-regular.woff2`、`cm-sans-bold.woff2`、`cm-hand-regular.woff2`），`font-display: swap`，四者合计 ≤ 600KB（614400 字节）。
- 文案（逐字）：班级「高三（3）班」、年级「2025 级」、刊号「回忆册 NO.01」、主标题「山水一程」「后会仍有期」、副标题「—— 我们的小三年」、尾声标题「未完待续」、隐私提示「仅限同学之间留念，请勿外传。」；图注只写画面可见内容，不写日期、不写人名；每张 alt ≥ 12 字。
- 图片派生：`dist/assets/photos/<id>-480.webp`（永远有，宽 = min(原宽,480)，q78）、`-960.webp`（原宽 > 480 时才有，q80）、`-1600.webp`（原宽 > 960 时才有，q82），不放大；原图 `dist/originals/<id>.<ext>`，JPEG 原图不得带 EXIF；LQIP 为 24px 宽 WebP data URI。
- 交互文案（逐字）：照片带按钮 `暂停` / `播放`；灯箱按钮 `下载原图`、`自动放映` → 播放中 `暂停` → 暂停中 `继续` → 结束 `重播`；结束状态 `#lb-status` 文本含 `放映结束`；下载文件名 `回忆册-NO.<no>-<id>.<ext>`。
- 测试用 Playwright 路径：`process.env.PLAYWRIGHT_PATH || 'E:/OpenCode/projects/prompt-party/node_modules/playwright'`（`createRequire` 绝对路径加载）；浏览器已在 `%LOCALAPPDATA%\ms-playwright`。
- 不改动以下设计决定：单页；`dist/data/photos.js` 用 `window.__MEMORY_DATA__ = {...};` 而非 fetch JSON；`app.js` 为经典脚本 IIFE（非 ES module，保证 `file://` 与无构建可跑）；`<dialog>` 做灯箱。
- `raw/`（原图，含同学肖像）与 `dist/`、生成的 `assets/fonts/`、`assets/photo-meta.json`、`reports/screenshots/` 一律写入 `.gitignore`，不提交。

## Review Focus

1. **无 JS / 脚本加载失败时页面不能空**：vendor 被拦截或 JS 全禁，标题、主图、`<noscript>` 相册、尾声仍要可见；`app.js` 对 `gsap/ScrollTrigger/Flip/Lenis` 全部做存在性判断（T4、T5、T9 测试）。
2. **连续快速操作的状态一致性**：连点筛选标签、灯箱连按方向键、自动放映重复切换/暂停/手动翻页、结束后再重播——不能出现计时器叠加、跳两张、焦点丢失或卡片显隐错乱（T5、T7、T8 测试）。
3. **极端图片比例**：360px 小图不得被放大到超过 `round(原宽 / 1.25)` 的显示宽度；竖长图、超宽图在灯箱内必须完整落在视口内（T5、T7 测试）。
4. **URL 参数与减弱动效**：`?chapter=` 未知/为空回退到「全部」并清理 URL；`prefers-reduced-motion: reduce` 下不启动 Lenis、照片带默认暂停但可手动播放、灯箱无 Ken Burns（T5、T6、T9 测试）。
5. **灯箱的滚动锁定与焦点归还**：打开时 `html.lb-open` 锁滚动（含 Lenis stop），Esc/背景点击/关闭后解除并让焦点回到触发元素（卡片或照片带按钮）（T7 测试）。

---

## 文件结构（最终形态）

```
class-memory/
├─ package.json                 # scripts: assets / fonts / build / all / test / serve
├─ .gitignore
├─ README.md                    # T10
├─ content/
│  ├─ site.json                 # T2
│  ├─ chapters.json             # T2
│  ├─ photos.json               # T2
│  └─ sources.txt               # T1（47 条原图 URL）
├─ raw/                         # T1 下载的原图（gitignored）
├─ assets/
│  ├─ photo-meta.json           # T3 生成（gitignored）
│  └─ fonts/                    # T3 生成（gitignored）
├─ vendor/                      # T3 拷入并提交：gsap.min.js ScrollTrigger.min.js Flip.min.js lenis.min.js lenis.css
├─ src/
│  ├─ index.html                # T4 模板（{{TOKEN}} 占位）
│  ├─ css/main.css              # T4/T5/T6/T7/T8/T9/T10 追加
│  └─ js/app.js                 # T5/T6/T7/T8/T9 追加
├─ scripts/
│  ├─ fetch_photos.py           # T1
│  ├─ prepare_assets.py         # T3
│  ├─ subset_fonts.py           # T3
│  ├─ copy_vendor.mjs           # T3
│  ├─ build.mjs                 # T4
│  └─ serve.mjs                 # T4
├─ tests/
│  ├─ pipeline.test.mjs         # T1
│  ├─ content.test.mjs          # T2
│  ├─ assets.test.mjs           # T3
│  ├─ build.test.mjs            # T4
│  ├─ e2e-helpers.mjs           # T5
│  ├─ e2e-gallery.test.mjs      # T5
│  ├─ e2e-film.test.mjs         # T6
│  ├─ e2e-lightbox.test.mjs     # T7
│  ├─ e2e-autoplay.test.mjs     # T8
│  ├─ e2e-motion.test.mjs       # T9
│  └─ e2e-responsive.test.mjs   # T10
├─ dist/                        # 构建产物（gitignored）
├─ reports/screenshots/         # 验收截图（gitignored）
└─ docs/superpowers/{specs,plans}/
```

---

### Task 1: 脚手架 + 来源清单 + 原图下载

**Files:**
- Create: `.gitignore`, `package.json`, `content/sources.txt`, `scripts/fetch_photos.py`, `tests/pipeline.test.mjs`
- Generated: `raw/doc-01.<ext>`…、`raw/raw-meta.json`

**Interfaces:**
- Produces: `content/sources.txt`（每行一个去 query 的 `https://docimgN.docs.qq.com/image/<id>.<ext>`）；`raw/raw-meta.json` = `[{ file:"raw/doc-01.jpg", url, bytes, sha256, w, h, format }]`（按 file 排序）。

- [ ] **Step 1: 初始化仓库与目录**

```bash
cd E:\OpenCode\class-memory
git init
mkdir content raw assets scripts tests src/css src/js vendor dist reports\screenshots
```

`.gitignore` 内容：

```
raw/
dist/
assets/fonts/
assets/photo-meta.json
reports/screenshots/
build/
node_modules/
__pycache__/
*.pyc
```

`package.json`：

```json
{
  "name": "class-memory",
  "private": true,
  "type": "module",
  "scripts": {
    "fetch": "python scripts/fetch_photos.py",
    "assets": "python scripts/prepare_assets.py",
    "fonts": "python scripts/subset_fonts.py",
    "vendor": "node scripts/copy_vendor.mjs",
    "build": "node scripts/build.mjs",
    "all": "python scripts/prepare_assets.py && python scripts/subset_fonts.py && node scripts/build.mjs",
    "serve": "node scripts/serve.mjs",
    "test": "node --test --test-concurrency=1 tests/"
  }
}
```

- [ ] **Step 2: 采集 47 个原图 URL → `content/sources.txt`**

用 browse（Edge：`browser: "edge-this-computer"`）打开 `https://docs.qq.com/doc/DZUF3bEp3eVpKaW5D` → 等加载完 → 点击缩放文字 `100%` 选菜单项 `50%` → 在页面里滚动 `#scrollable` 到底（每 500px 停约 300ms，到底后再等 1.2s 触发懒加载）→ 取 `performance.getEntriesByType('resource')` 中匹配 `/docimg\d*\.docs\.qq\.com\/image\//` 的 URL、去重、去掉 `?` 及之后内容、排序后写入 `content/sources.txt`。预期 47 行；若数量不同，重跑一次并记录实际数量（后续测试用 `raw-meta.json` 的实际条数 `N_RAW`，不写死 47，但须 ≥ 45 且与目视一致）。采集完关闭该标签组。

- [ ] **Step 3: 写失败测试 `tests/pipeline.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');
const sources = fs.readFileSync(path.join(root, 'content/sources.txt'), 'utf8').trim().split(/\r?\n/);

test('sources.txt: unique docimg originals, no query strings', () => {
  assert.ok(sources.length >= 45 && sources.length <= 60, `got ${sources.length}`);
  assert.equal(new Set(sources).size, sources.length);
  for (const u of sources) assert.match(u, /^https:\/\/docimg\d+\.docs\.qq\.com\/image\/[\w.-]+\.(jpe?g|png)$/);
});

test('raw files match sources, valid JPEG/PNG, sha256 recorded', () => {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'raw/raw-meta.json'), 'utf8'));
  assert.equal(meta.length, sources.length);
  assert.deepEqual(meta.map(m => m.url).sort(), [...sources].sort());
  for (const m of meta) {
    const buf = fs.readFileSync(path.join(root, m.file));
    assert.equal(buf.length, m.bytes); assert.ok(m.w > 0 && m.h > 0);
    assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), m.sha256);
    const jpg = buf[0] === 0xff && buf[1] === 0xd8; const png = buf.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
    assert.ok(jpg || png, `${m.file} not an image`);
  }
});
```

- [ ] **Step 4: 运行测试确认失败**

Run: `node --test tests/pipeline.test.mjs` → 失败（`ENOENT raw/raw-meta.json`）。

- [ ] **Step 5: 实现 `scripts/fetch_photos.py`**

- 读 `content/sources.txt`；对第 i 条（1 起）请求原 URL，请求头 `Referer: https://docs.qq.com/` 与桌面 UA；重试 3 次（间隔 1s、2s）；失败收集后以退出码 1 结束。
- 保存为 `raw/doc-{i:02d}.{ext}`（ext 取 URL 路径扩展名小写，`jpeg` 保留 `jpeg`）。
- 用 PIL 打开记录 `w,h,format`；算 `sha256`、`bytes`；写 `raw/raw-meta.json`（按 file 排序，`indent=2, ensure_ascii=False`）。
- 打印 `downloaded N/N, total X MB, unique hashes M`。

- [ ] **Step 6: 下载并让测试通过**

Run: `python scripts/fetch_photos.py` → `downloaded 47/47`（或实际数）；`node --test tests/pipeline.test.mjs` → PASS。

- [ ] **Step 7: Commit**

```bash
git add .gitignore package.json content/sources.txt scripts/fetch_photos.py tests/pipeline.test.mjs
git commit -m "feat: scaffold project and fetch original photos from source doc"
```

---

### Task 2: 内容清单（site / chapters / photos）

**Files:**
- Create: `content/site.json`, `content/chapters.json`, `content/photos.json`, `tests/content.test.mjs`

**Interfaces:**
- Consumes: `raw/raw-meta.json`（raw 文件名、sha256、宽高）。
- Produces: 三个内容 JSON；`photos.json` 条目 = `{ id:"p01", raw:"raw/doc-01.jpg", chapter:"graduation", caption:"…", alt:"…", hidden:false }`；`id` 规则 `p\d{2}` 连续编号；可见照片顺序 = 数组顺序 = 照片墙顺序 = 灯箱顺序；`no`（"01"…）在构建时按可见顺序生成。

- [ ] **Step 1: 生成联系表并逐张看图**

写一次性 Python 片段（不提交）：按 `raw/raw-meta.json` 顺序，每 6 张拼一张 `temp/contact-XX.jpg`（每格 520px 宽、顶部写 raw 文件名、保持比例），逐张阅读；看不清的细节直接看 `raw/doc-XX.*` 原图。记录每张的：画面主体、事件类型（教室/运动会/晚会/劳动实践/毕业/其他）、哪些是重复图（sha256 相同或肉眼几乎相同——后者只隐藏完全重复或明显连拍重复，其余保留）、候选主图（最清晰最完整的毕业谢幕大合影）。

- [ ] **Step 2: 写 `content/site.json`**

```json
{
  "class_name": "高三（3）班",
  "year": "2025 级",
  "issue": "回忆册 NO.01",
  "title_lines": ["山水一程", "后会仍有期"],
  "subtitle": "—— 我们的小三年",
  "hero_photo": "p01",
  "hero_caption": "山水相逢，后会有期 —— 毕业晚会谢幕",
  "ending_title": "未完待续",
  "ending_text": "三年，六个章节，{count} 张照片。剩下的，等你们来补。",
  "ending_notice": "上传照片的功能正在筹备中——到时候大家可以把手机里的照片也放进来。在那之前，想补照片可以先发给群里的收集同学。",
  "privacy_note": "仅限同学之间留念，请勿外传。",
  "autoplay_ms": 5000
}
```
（`hero_photo` 与 `hero_caption` 按实际选中主图改。）

- [ ] **Step 3: 写 `content/chapters.json`**

```json
[
  { "slug": "classroom",  "no": "01", "name": "教室",     "en": "CLASSROOM",  "blurb": "黑板、课桌和没写完的卷子" },
  { "slug": "sports",     "no": "02", "name": "运动会",   "en": "SPORTS DAY", "blurb": "跑道、球场和看台" },
  { "slug": "stage",      "no": "03", "name": "晚会",     "en": "STAGE",      "blurb": "灯光亮起的几个小时" },
  { "slug": "labor",      "no": "04", "name": "劳动实践", "en": "HANDS-ON",   "blurb": "大棚、玉米地，还有掰下来的玉米" },
  { "slug": "graduation", "no": "05", "name": "毕业",     "en": "GRADUATION", "blurb": "谢幕、合照和新的开始" },
  { "slug": "misc",       "no": "06", "name": "其他",     "en": "MOMENTS",    "blurb": "零散的自拍、海报和小画面" }
]
```

- [ ] **Step 4: 写失败测试 `tests/content.test.mjs`**

断言：
- `site`：`class_name==='高三（3）班'`、`year==='2025 级'`、`issue==='回忆册 NO.01'`、`title_lines` 两项、`subtitle`、`ending_title==='未完待续'`、`ending_text` 含 `{count}`、`title_lines` 每项 2–8 字；`hero_photo` 指向一条可见照片。
- `chapters`：6 项，slug 顺序 `classroom,sports,stage,labor,graduation,misc`，`no` 为 `01..06`，每项 `name/en/blurb` 非空。
- `photos`：
  - 所有 `raw` 存在于 `raw/raw-meta.json`，且 47 个 raw 文件每一个至少被一条记录引用（`hidden` 也算）。
  - `id` 唯一且匹配 `/^p\d{2}$/`；`chapter` 在 6 个 slug 内；`hidden` 为布尔。
  - 可见条目：`caption` 长度 6–24、`alt` 长度 12–60；`caption`/`alt` 不含 `/\d{4}\s*年|\d{1,2}\s*月\d{1,2}\s*日/`；可见条目 `raw` 的 sha256 互不相同（去重）；每个章节可见数 ≥ 1；可见总数在 35–60。
  - 隐藏条目不必有图注（可留空字符串），但 `chapter` 仍合法。

- [ ] **Step 5: 写 `content/photos.json` 并让测试通过**

47 条记录：重复/不想展示的设 `"hidden": true` 并把 `chapter` 归到最贴近的章节。图注 8–16 字、只描述可见画面（如「教室里的全班合影」「跑道上举旗的队伍」「毕业晚会谢幕大合影」）；alt 写完整画面（横幅文字、人数感、场景、动作），不使用同学姓名与日期。按「主图 → 毕业 → 晚会 → 运动会 → 教室 → 劳动实践 → 其他」或更有叙事感的顺序排列可见条目（`p01` 为主图）。可在不改变事实的前提下微调 `site.hero_caption`。

Run: `node --test tests/content.test.mjs` → PASS（不通过就改 JSON 直到通过）。

- [ ] **Step 6: Commit**

```bash
git add content/site.json content/chapters.json content/photos.json tests/content.test.mjs
git commit -m "feat: curate chapters, captions and photo manifest"
```

---

### Task 3: 派生图 + 字体子集 + vendor

**Files:**
- Create: `scripts/prepare_assets.py`, `scripts/subset_fonts.py`, `scripts/copy_vendor.mjs`, `tests/assets.test.mjs`
- Generated: `dist/assets/photos/*.webp`, `dist/originals/*`, `assets/photo-meta.json`, `assets/fonts/*.woff2`, `vendor/*`

**Interfaces:**
- Consumes: `content/*.json`、`raw/*`（Task 1/2）。
- Produces:
  - `assets/photo-meta.json`：`{ "<id>": { raw, sha256, origW, origH, ext, original:"originals/p01.jpg", variants:{ "480":{src:"assets/photos/p01-480.webp",w,h,bytes}, "960"?:…, "1600"?:… }, lqip:"data:image/webp;base64,…" } }`（只含可见照片）。
  - `assets/fonts/cm-{serif-heavy,sans-regular,sans-bold,hand-regular}.woff2`。
  - `vendor/`：`gsap.min.js`、`ScrollTrigger.min.js`、`Flip.min.js`、`lenis.min.js`、`lenis.css`。

- [ ] **Step 1: 写失败测试 `tests/assets.test.mjs`**

断言（用 `node:test`）：
- 对每条可见照片：meta 存在；`variants["480"]` 必有，`"960"` 有 ⇔ `origW>480`，`"1600"` 有 ⇔ `origW>960`；每个变体 `w === Math.min(origW, cap)`、`h === Math.round(origH * w / origW)`；文件存在、以 `RIFF` 开头且 8–11 字节为 `WEBP`、字节数与 `bytes` 一致；`480` ≤ 200KB、`960` ≤ 400KB、`1600` ≤ 800KB；`lqip` 以 `data:image/webp;base64,` 开头且长度 < 1600。
- `originals/<id>.<ext>` 存在、字节数 > 0；若为 JPEG，文件字节中不含 `Exif\0\0`。
- 四个字体文件存在、前 4 字节为 `wOF2`、合计字节 ≤ 614400。
- `vendor/` 五个文件存在；`gsap.min.js` 含 `gsap`、`lenis.min.js` 含 `Lenis`、`lenis.css` 含 `.lenis`。

- [ ] **Step 2: 运行测试确认失败** → `node --test tests/assets.test.mjs` 失败（缺 meta/文件）。

- [ ] **Step 3: 实现 `scripts/prepare_assets.py`**

- 读 `content/photos.json`（只处理 `hidden` 不为 true 的）与 `raw/raw-meta.json`；开始前清空 `dist/assets/photos/*.webp` 与 `dist/originals/*`。
- 变体：`for cap, q in ((480,78),(960,80),(1600,82))`；`if cap != 480 and origW <= cap: skip`；`tw = min(origW, cap)`；`th = round(origH * tw / origW)`；`img.convert("RGBA" if has alpha else "RGB").resize((tw, th), Image.LANCZOS).save(path, "WEBP", quality=q, method=6)`。
- LQIP：`lw=24, lh=max(1, round(origH*24/origW))`，WebP `quality=35`，base64 → data URI。
- 原图：`bool(img.getexif())` 为真时去 EXIF 重存（JPEG：`quality=95, optimize=True, exif=b""`；PNG：`save(out, optimize=True)`，不带 exif/pnginfo），否则 `shutil.copyfile`；目标扩展名 = raw 扩展名（`jpeg` 写作 `jpeg`，meta 中 `ext` 同）。
- 写 `assets/photo-meta.json`（顺序同 photos.json，`ensure_ascii=False, indent=2`），打印总数与各变体体积区间。

- [ ] **Step 4: 实现 `scripts/subset_fonts.py`**

- 字符集构造（每个集合都并入 ASCII 可打印字符与常用中文标点 `，。、；：？！“”‘’（）《》〈〉——……·—`）：
  - `UI`：`src/index.html` 与 `src/js/app.js` 的文本（文件不存在则跳过）+ `site.json`/`chapters.json` 的全部字符串值；
  - `HAND`：所有可见照片的 `caption` + `site.hero_caption` + `site.ending_title` + `site.ending_text`；
  - `DISPLAY`：`site.title_lines` + `site.ending_title` + 章节 `name` + 固定词 `照片墙 正在放映 回忆册 尾声`。
- 映射并用 `D:\Miniconda3\Scripts\pyftsubset.exe`（`--text-file=<build/chars-*.txt> --flavor=woff2 --layout-features=* --no-hinting --output-file=...`）：
  - `E:\OpenCode\fonts\build\SourceHanSerifCN-Heavy.ttf` + `DISPLAY` → `assets/fonts/cm-serif-heavy.woff2`
  - `E:\OpenCode\fonts\build\SourceHanSansCN-Regular.ttf` + `UI` → `cm-sans-regular.woff2`
  - `E:\OpenCode\fonts\build\SourceHanSansCN-Bold.ttf` + `UI` → `cm-sans-bold.woff2`
  - `E:\OpenCode\fonts\src\LXGWWenKai-Regular.ttf` + `HAND` → `cm-hand-regular.woff2`
- 中间文件写 `build/`（gitignored）；打印每个文件字节数与合计；合计 > 614400 时退出码 1（需精简字符集，例如 UI 集合不再并入 `caption/alt`）。

- [ ] **Step 5: 实现 `scripts/copy_vendor.mjs`**

用 `execSync('npm root -g')` 得全局 node_modules（可用 `NPM_GLOBAL_ROOT` 覆盖），从 `gsap/dist/{gsap,ScrollTrigger,Flip}.min.js`、`lenis/dist/{lenis.min.js,lenis.css}` 复制到 `vendor/`；源缺失时抛出含 `npm i -g gsap@3.15.0 lenis@1.3.25` 提示的错误。

- [ ] **Step 6: 生成并让测试通过**

Run: `python scripts/prepare_assets.py && python scripts/subset_fonts.py && node scripts/copy_vendor.mjs && node --test tests/assets.test.mjs` → PASS。

- [ ] **Step 7: Commit**（`vendor/` 要提交；`assets/fonts`、`assets/photo-meta.json`、`dist/` 被忽略）

```bash
git add scripts/prepare_assets.py scripts/subset_fonts.py scripts/copy_vendor.mjs tests/assets.test.mjs vendor/
git commit -m "feat: derive webp variants, subset fonts, vendor gsap and lenis"
```

---

### Task 4: 模板、构建脚本与首屏（书眉 / Hero / 尾声）

**Files:**
- Create: `src/index.html`, `src/css/main.css`, `scripts/build.mjs`, `scripts/serve.mjs`, `tests/build.test.mjs`
- Modify: `package.json`（如需）

**Interfaces:**
- Consumes: 内容 JSON、`assets/photo-meta.json`、`assets/fonts/*`、`vendor/*`。
- Produces:
  - `scripts/build.mjs` 导出 `export async function buildProject(rootDir = defaultRoot)` → `{ outDir, count, heroId }`；直接运行（`node scripts/build.mjs`）时打印 `built: N photos, hero p01, dist/`。
  - `scripts/serve.mjs` 导出 `export async function startStaticServer(rootDir)` → `{ url, close() }`（端口 0 自动分配，仅监听 127.0.0.1；支持 html/css/js/json/webp/png/jpg/svg/woff2 的 MIME）；直接运行默认服务 `dist/` 于 `PORT||4173`。
  - `dist/`：`index.html`、`data/photos.js`、`css/main.css`、`js/app.js`、`assets/…`、`originals/…`、`vendor/…`。
  - 模板占位符（构建后不得残留 `{{`）：`{{pageTitle}}` `{{metaDescription}}` `{{PRELOAD_HERO}}` `{{ISSUE}}` `{{YEAR}}` `{{CLASS_NAME}}` `{{TITLE_1}}` `{{TITLE_2}}` `{{SUBTITLE}}` `{{HERO_META}}` `{{HERO_PICTURE}}` `{{HERO_CAPTION}}` `{{CHAPTER_INDEX}}` `{{CHAPTER_TABS}}` `{{WALL_COUNT}}` `{{NOSCRIPT_GALLERY}}` `{{ENDING_TITLE}}` `{{ENDING_TEXT}}` `{{ENDING_NOTICE}}` `{{FOOTER_META}}` `{{PRIVACY_NOTE}}` `{{AUTOPLAY_MS}}`。

- [ ] **Step 1: 写失败测试 `tests/build.test.mjs`**

`before()` 调 `await buildProject()`。断言：
- `dist/index.html` 存在；不含 `{{`；含 `lang="zh-CN"`、`noindex`、`2025 级`、`高三（3）班`、`山水一程`、`后会仍有期`、`回忆册 NO.01`、`未完待续`、`仅限同学之间留念，请勿外传。`、`id="film"`、`id="wall"`、`id="ending"`、`id="lightbox"`、`id="wall-grid"`、`id="wall-tabs"`、`id="film-toggle"`。
- `<link rel="preload" as="image"` 出现且 href 含 hero 的派生图路径；hero `<img` 带 `fetchpriority="high"`。
- `#wall-tabs` 内 `data-chapter` 按钮数 = 章节数 + 1，首个为 `all`，文字含每章 `no`、`name` 与对应数量。
- `<noscript>` 内含 N 个 `<img`（N = 可见照片数），且 `src` 均为 `assets/photos/…-480.webp`。
- 不存在外部资源引用：`html` 不匹配 `/<(script|link|img)[^>]+(src|href)="https?:\/\//` 且不含 `url(http`。
- `dist/data/photos.js` 在 `node:vm` 沙箱（`{ window: {} }`）里执行后：`window.__MEMORY_DATA__` 含 `site`、`chapters`、`photos`；`photos.length === N`；每项含 `id,no,chapter,chapterName,chapterNo,caption,alt,w,h,thumb,mid,large,lqip,original,downloadName,small`（`mid`/`large` 可为 `null`）；`no` 依次为 `01..N`；`chapters` 每项 `count` 正确且合计 = N；`downloadName` 匹配 `/^回忆册-NO\.\d{2}-p\d{2}\.(jpe?g|png)$/`；`small === (w < 500)`。
- 静态拷贝存在：`dist/css/main.css`、`dist/js/app.js`、`dist/vendor/{gsap,ScrollTrigger,Flip}.min.js`、`dist/vendor/{lenis.min.js,lenis.css}`、四个字体、hero 的 `-480.webp`。

- [ ] **Step 2: 运行测试确认失败** → `node --test tests/build.test.mjs` 失败。

- [ ] **Step 3: 写 `src/index.html` 模板**

结构（类名/ID 是后续测试契约，逐字使用）：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>{{pageTitle}}</title>
  <meta name="description" content="{{metaDescription}}">
  <link rel="icon" href="data:image/svg+xml,...（红底白字“回”方印，URL 编码）">
  {{PRELOAD_HERO}}
  <link rel="stylesheet" href="vendor/lenis.css">
  <link rel="stylesheet" href="css/main.css">
</head>
<body id="top" data-autoplay-ms="{{AUTOPLAY_MS}}">
  <a class="skip-link" href="#wall">跳到照片墙</a>
  <header class="masthead">
    <p class="masthead-left"><span class="masthead-mark" aria-hidden="true"></span>{{ISSUE}}</p>
    <p class="masthead-right"><span>{{YEAR}} · {{CLASS_NAME}}</span><span class="masthead-count">图集 {{WALL_COUNT}}</span></p>
  </header>
  <main>
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <h1 id="hero-title" class="hero-title"><span class="hero-title-line">{{TITLE_1}}</span><span class="hero-title-line hero-title-line--2">{{TITLE_2}}</span></h1>
        <p class="hero-sub">{{SUBTITLE}}</p>
        <p class="hero-meta">{{HERO_META}}</p>
        <a class="hero-cta" href="#film">翻开回忆 <span aria-hidden="true">↓</span></a>
      </div>
      <figure class="hero-figure">
        <span class="hero-tape" aria-hidden="true"></span>
        {{HERO_PICTURE}}
        <figcaption class="hero-caption">{{HERO_CAPTION}}</figcaption>
      </figure>
      <nav class="hero-index" aria-label="章节索引">{{CHAPTER_INDEX}}</nav>
    </section>
    <section id="film" class="film" aria-labelledby="film-title">
      <div class="film-head">
        <h2 id="film-title" class="film-title"><span class="film-dot" aria-hidden="true"></span>正在放映</h2>
        <button type="button" id="film-toggle" class="film-toggle" aria-pressed="false">暂停</button>
        <p class="film-hint">点击任意照片放大</p>
      </div>
      <div class="film-rows" aria-label="自动滚动的照片带">
        <div class="film-row film-row--a"><div class="film-track"></div></div>
        <div class="film-row film-row--b"><div class="film-track"></div></div>
      </div>
    </section>
    <section id="wall" class="wall" aria-labelledby="wall-title">
      <div class="wall-head">
        <h2 id="wall-title" class="wall-title">照片墙 <span class="wall-title-en">THE WALL</span></h2>
        <p id="wall-count" class="wall-count">{{WALL_COUNT}}</p>
      </div>
      <div id="wall-tabs" class="wall-tabs" role="group" aria-label="按章节筛选">{{CHAPTER_TABS}}</div>
      <div id="wall-grid" class="wall-grid"></div>
      <noscript><div class="noscript-gallery">{{NOSCRIPT_GALLERY}}</div></noscript>
    </section>
    <section id="ending" class="ending" aria-labelledby="ending-title">
      <h2 id="ending-title" class="ending-title">{{ENDING_TITLE}}</h2>
      <p class="ending-text">{{ENDING_TEXT}}</p>
      <p class="ending-notice">{{ENDING_NOTICE}}</p>
    </section>
  </main>
  <footer class="site-footer">
    <p>{{FOOTER_META}}</p>
    <p>{{PRIVACY_NOTE}} <a class="back-top" href="#top">回到顶部 ↑</a></p>
  </footer>
  <dialog id="lightbox" class="lightbox" aria-label="照片大图">
    <div class="lb-shell">
      <div class="lb-top"><p class="lb-meta"><span id="lb-no" class="lb-no"></span><span id="lb-chapter" class="lb-chapter"></span></p><button type="button" id="lb-close" class="lb-icon" aria-label="关闭">×</button></div>
      <div id="lb-ticks" class="lb-ticks" aria-hidden="true"></div>
      <div class="lb-stage" id="lb-stage">
        <button type="button" id="lb-prev" class="lb-arrow lb-arrow--prev" aria-label="上一张">←</button>
        <img id="lb-img" class="lb-img" alt="">
        <button type="button" id="lb-next" class="lb-arrow lb-arrow--next" aria-label="下一张">→</button>
      </div>
      <div class="lb-bottom">
        <p id="lb-status" class="lb-status" aria-live="polite"></p>
        <p id="lb-caption" class="lb-caption"></p>
        <div class="lb-actions"><a id="lb-download" class="lb-btn" download>下载原图</a><button type="button" id="lb-play" class="lb-btn" aria-pressed="false">自动放映</button></div>
      </div>
    </div>
  </dialog>
  <script src="data/photos.js"></script>
  <script src="vendor/gsap.min.js"></script>
  <script src="vendor/ScrollTrigger.min.js"></script>
  <script src="vendor/Flip.min.js"></script>
  <script src="vendor/lenis.min.js"></script>
  <script src="js/app.js"></script>
</body>
</html>
```

注意：书眉里的 `图集 {{WALL_COUNT}}` 与 `#wall-count` 共用 `{{WALL_COUNT}}` 占位（构建时替换为 `共 N 张` 形式，见 Step 4）。

- [ ] **Step 4: 实现 `scripts/build.mjs`**

- 读取内容；可见照片按数组顺序编号 `no = String(i+1).padStart(2,'0')`；合并 `assets/photo-meta.json` 生成 `photos` 条目：`{ id,no,chapter,chapterNo,chapterName,caption,alt,w:origW,h:origH,small:origW<500,thumb:variants["480"],mid:variants["960"]??null,large:variants["1600"]??null,lqip,original,ext,downloadName:"回忆册-NO."+no+"-"+id+"."+ext }`。
- 章节条目加 `count`（不可变地复制 `chapters.json`）。
- 渲染 token：`pageTitle = title_lines.join('，') + ' · ' + year + class_name + '回忆册'`；`metaDescription = year + ' ' + class_name + ' 的班级回忆册，共 ' + N + ' 张照片。'`；`HERO_META = year + ' · ' + class_name + ' · ' + N + ' 张照片 · ' + chapters.length + ' 个章节'`；`WALL_COUNT = '共 ' + N + ' 张'`（照片墙与书眉均用此串）；`HERO_PICTURE` = hero `<img class="hero-img" src=mid/thumb srcset=… sizes="(min-width: 1024px) 52vw, 100vw" width height alt="hero.alt" fetchpriority="high" decoding="async">`（src 取 mid 否则 thumb；srcset 由 thumb+mid+large 组 `w` 描述符）；`PRELOAD_HERO` = `<link rel="preload" as="image" href="<同 src>" imagesrcset="<同 srcset>" imagesizes="(min-width: 1024px) 52vw, 100vw" fetchpriority="high">`；`CHAPTER_INDEX` = 每章 `<a class="hero-index-item" href="#wall" data-chapter-link="<slug>"><span class="hero-index-no"><no></span><name></a>`；`CHAPTER_TABS` = `<button type="button" class="tab is-active" data-chapter="all" aria-pressed="true">全部<span class="tab-count">N</span></button>` + 每章 `<button type="button" class="tab" data-chapter="<slug>" aria-pressed="false"><no> <name><span class="tab-count">count</span></button>`；`NOSCRIPT_GALLERY` = `<ul class="noscript-list">` + 每张 `<li><a href="<original>"><img src="<thumb.src>" width height alt loading="lazy"></a><p>NO.<no> · <chapterName> · <caption></p></li>`；`ENDING_TEXT` = `site.ending_text.replaceAll('{count}', String(N))`；`FOOTER_META = issue + ' · ' + year + ' · ' + class_name`；其余 token 直接取 site 字段（`HERO_CAPTION` = `site.hero_caption`，`AUTOPLAY_MS` = `String(site.autoplay_ms || 5000)`）。替换用单趟正则 `/\{\{(\w+)\}\}/g`，遇到未知 token 抛错；结束后再断言无 `{{` 残留。
- 写 `dist/data/photos.js`：`window.__MEMORY_DATA__ = ` + `JSON.stringify({ site, chapters, photos })` + `;\n`。
- 拷贝：`src/css/main.css` → `dist/css/`；`src/js/app.js`（若存在）→ `dist/js/`；`vendor/*` → `dist/vendor/`；`assets/fonts/*.woff2` → `dist/assets/fonts/`；`assets/photo-meta.json` 里各照片变体文件 → `dist/assets/photos/`（源在 `dist/assets/photos/` 已是最终位置，无需重复拷）；`raw/<raw>` → meta 的 `original` 路径（`prepare_assets.py` 已写 `dist/originals/`，构建时确认存在）。
  - 简化：`prepare_assets.py` 已把派生图与原图直接写到 `dist/`；`build.mjs` 只负责清理并重建 `dist/index.html`、`dist/data/photos.js`，拷贝 css/js/vendor/fonts，并校验上列文件存在（缺任何文件即抛错，提示先跑 `npm run assets && npm run fonts && npm run vendor`）。

- [ ] **Step 5: 写 `src/css/main.css` 第一部分**

- `@font-face`：`CM Serif`（900 → `../assets/fonts/cm-serif-heavy.woff2`）、`CM Sans`（400 → `cm-sans-regular.woff2`；700 → `cm-sans-bold.woff2`）、`CM Hand`（400 → `cm-hand-regular.woff2`），均 `format("woff2")`、`font-display: swap`。
- `:root` 令牌（Global Constraints 里的 hex 全部落为 CSS 变量，另加字号/间距/容器宽度变量）；`*{box-sizing:border-box}`；`html{scroll-behavior:smooth}`（`prefers-reduced-motion` 时 `auto`）；`body` 纸色底、墨色、`font-family: "CM Sans", "PingFang SC", "Microsoft YaHei", sans-serif`、16px/1.7、细噪点 `body::before`（fixed 全屏、内联 SVG `feTurbulence` data URI、`opacity:.045`、`pointer-events:none`、`z-index:0`）；主内容 `position:relative; z-index:1`；`[hidden]{display:none!important}`；`.skip-link` 聚焦可见；`::selection{background:var(--accent);color:#fff}`。
- 书眉 `.masthead`：`border-top:4px solid var(--accent)`（页顶红线）、底部 1px `--rule`、左右两端对齐、等宽感小字（`font-size:12px; letter-spacing:.08em`）、红色小方块标记 `.masthead-mark`；`<760px` 隐藏 `.masthead-count` 与 `.masthead-left` 的刊号中段可精简，保证不换行溢出。
- Hero `.hero`：桌面 `display:grid; grid-template-columns:repeat(12,1fr); column-gap:24px; padding:72px clamp(24px,4vw,64px) 56px; max-width:1440px; margin-inline:auto`。`.hero-copy{grid-column:1/7; align-self:center}`；`.hero-title{font-family:"CM Serif"; font-weight:900; font-size:clamp(56px, 9vw, 136px); line-height:.95; letter-spacing:.01em; margin:0 0 24px}`；第二行 `.hero-title-line--2{padding-left:.55em}`（错落）；`.hero-sub{font-family:"CM Hand"; font-size:clamp(20px,2.2vw,30px); color:var(--ink-muted)}`；`.hero-meta{font-size:14px; letter-spacing:.06em; color:var(--ink-muted)}`；`.hero-cta` 方角红底白字按钮（`min-height:48px; padding:12px 28px; background:var(--accent); color:#fff; border-radius:0; text-decoration:none; display:inline-flex; gap:10px; align-items:center; transition:background .2s, transform .2s`；hover `background:var(--accent-ink); transform:translateY(-2px)`）。
  `.hero-figure{grid-column:7/13; grid-row:1; margin:0; position:relative; align-self:center; justify-self:end; width:min(100%, 680px)}`；照片纸边：`padding:10px 10px 14px; background:var(--paper-raised); box-shadow:0 1px 0 rgba(27,25,22,.08), 0 18px 40px -24px rgba(27,25,22,.35); transform:rotate(.6deg)`；`.hero-img{display:block; width:100%; height:auto}`；`.hero-tape{position:absolute; top:-14px; left:-28px; width:132px; height:30px; background:rgba(214,196,158,.72); transform:rotate(-3.2deg); clip-path:polygon(0 8%,4% 0,97% 3%,100% 22%,98% 92%,93% 100%,3% 96%,0 80%); box-shadow:0 1px 2px rgba(0,0,0,.08); z-index:2}`（全站唯一胶带）；`.hero-caption{font-family:"CM Hand"; margin-top:12px; font-size:16px; color:var(--ink-muted); text-align:right}`；`.hero-index{grid-column:1/-1; display:flex; flex-wrap:wrap; gap:8px 28px; border-top:1px solid var(--rule); margin-top:48px; padding-top:18px}`，`.hero-index-item{...}`（无下划线、hover 变红、`.hero-index-no` 小号等宽数字）。
- 响应式（`@media (max-width:1023px)`）：Hero 单栏 `display:block`，标题 `clamp(48px, 12vw, 84px)`，主图在文字之后满宽（`margin-top:32px; transform:rotate(.4deg)`），CTA 保持 48px 高，章节索引横向 `overflow-x:auto` 不换行。
- 尾声 `.ending`：`padding:clamp(96px, 16vh, 200px) 24px; text-align:center; max-width:820px; margin-inline:auto`；`.ending-title{font-family:"CM Hand"; font-size:clamp(56px, 8vw, 104px); font-weight:400; color:var(--ink)}`；`.ending-text{font-family:"CM Serif"; font-size:clamp(18px, 2.2vw, 24px)}`；`.ending-notice{max-width:560px; margin:32px auto 0; color:var(--ink-muted); font-size:15px}`。
- 页脚 `.site-footer`：顶部 1px `--rule`，左右两端对齐小字，`@media (max-width:639px)` 堆叠；`.back-top` 红色下划线链接。
- 灯箱先只写最基础的隐藏态（`dialog.lightbox:not([open]){display:none}`），完整样式在 Task 7。
- 这一任务不写照片墙/照片带/灯箱的视觉样式（后续任务追加）。

- [ ] **Step 6: 写 `scripts/serve.mjs`**（`node:http` + `node:fs/promises`；`startStaticServer(rootDir)`：`createServer` 监听 `127.0.0.1` 端口 0，返回 `{ url, close }`；`/` 映射 `index.html`；防目录穿越；CLI 入口 `if (import.meta.url === pathToFileURL(process.argv[1]).href)` 启动 `dist/` 于 `process.env.PORT || 4173`）。

- [ ] **Step 7: 重跑字体子集 + 构建 + 跑测试**

先写一个最小的 `src/js/app.js`（Task 5 会扩充）：`(function(){'use strict'; const D=window.__MEMORY_DATA__; if(!D) return; function init(){ /* wall & film rendering added in Task 5/6 */ } init(); })();`
Run: `python scripts/subset_fonts.py && node scripts/build.mjs && node --test tests/build.test.mjs tests/assets.test.mjs` → 全部 PASS；再 `node scripts/serve.mjs` 后用 Playwright 截 1440×900 与 390×844 的 Hero 截图存 `reports/screenshots/`，目视确认：标题两行错落、主图纸边+胶带、顶部红线、纸纹、无横向滚动条。有排版问题当场修 CSS。

- [ ] **Step 8: Commit**

```bash
git add src/index.html src/css/main.css src/js/app.js scripts/build.mjs scripts/serve.mjs tests/build.test.mjs
git commit -m "feat: build pipeline with masthead, hero, ending and static shell"
```

---

### Task 5: 照片墙（瀑布流 + 分类筛选 + URL 同步）

**Files:**
- Create: `tests/e2e-helpers.mjs`, `tests/e2e-gallery.test.mjs`
- Modify: `src/js/app.js`, `src/css/main.css`

**Interfaces:**
- Consumes: `window.__MEMORY_DATA__`、`scripts/serve.mjs`、构建后的 `dist/`。
- Produces（DOM 契约）：
  - 卡片：`<article class="card" data-id="p01" data-chapter="graduation" style="--card-max:288px">`（仅 `small` 照片设 `--card-max = Math.round(w/1.25)+'px'`）内含 `<button type="button" class="card-btn" aria-haspopup="dialog" aria-label="查看大图：<caption>">` + `<span class="card-media" style="aspect-ratio:w / h">` 包 `<img src=thumb.src srcset sizes="(min-width:1280px) 25vw, (min-width:1024px) 33vw, 50vw" width height alt loading="lazy" decoding="async">` + `<span class="card-cap"><span class="card-no">NO.01</span><span class="card-chapter">毕业</span><span class="card-text">caption</span></span>`。
  - 筛选标签：`#wall-tabs .tab[data-chapter]`，激活态加 `.is-active` 且 `aria-pressed="true"`。
  - 计数：`#wall-count` → 全部：`共 N 张 · 6 个章节`；某章：`<no> <name> · <count> 张`。
  - `tests/e2e-helpers.mjs` 导出 `launchBrowser()`、`openPage(browser, baseUrl, { width=1440, height=900, reducedMotion='no-preference', js=true, path='', block=[] } = {})` → `{ context, page, diag }`，`diag = { consoleErrors:[], pageErrors:[], failed:[], external:[] }`（`external` = 不以 `baseUrl` 开头且非 `data:`/`blob:` 的请求 URL；`failed` = `requestfailed` 与 `response.status()>=400`；`block` 为要 `route('abort')` 的 glob 数组）。

- [ ] **Step 1: 写 `tests/e2e-helpers.mjs`（见 Interfaces；使用 `createRequire` 加载 Playwright，`page.goto(baseUrl + path, { waitUntil: 'load' })`，等 `#wall-grid .card` 出现或 3s 超时）**

- [ ] **Step 2: 写失败测试 `tests/e2e-gallery.test.mjs`**

`before`: 启动 server（`startStaticServer(dist)`）+ `chromium.launch()`；`after`: 关闭。用 `N`（从 `dist/data/photos.js` 在测试进程里 `vm` 读取）与各章节数量做断言：
1. `loads clean & renders all cards`：`.card` 数量 === N；全部可见（`offsetParent !== null`）；`diag.consoleErrors/pageErrors/failed/external` 均为空。
2. `filter: sports`：点 `.tab[data-chapter="sports"]` → 等 800ms → 可见 `.card` 数 === sports 数、每条 `data-chapter==='sports'`；`#wall-count` 文本 === `02 运动会 · <n> 张`；URL `chapter=sports`；该 tab `aria-pressed=true` 且 `.is-active`，其余 false。
3. `filter: all`：点 `all` → 可见 N 张；`#wall-count` === `共 N 张 · 6 个章节`；URL 无 `chapter` 参数。
4. `deep link & invalid param`：`path:'?chapter=classroom'` 加载 → 只显示教室卡片且 tab 激活；`path:'?chapter=nope'` 加载 → 显示全部且 URL 已移除 `chapter`（`replaceState` 后 `location.search === ''`）。
5. `rapid filter clicks settle on last`：依次快速点 sports → stage → classroom（无等待）→ 等 900ms → 状态等于 classroom。
6. `small photo is not upscaled`：取数据里最小的 `w` 对应 `data-id`；其 `.card-media` 的 `boundingBox().width <= Math.round(w/1.25) + 1`，且 `<=` 原宽。
7. `keyboard operable`：`page.focus('.tab[data-chapter="labor"]')` + `press('Enter')` → 筛出生动实践卡片。

- [ ] **Step 3: 运行确认失败** → `node --test tests/e2e-gallery.test.mjs` 失败（`.card` 数 0）。

- [ ] **Step 4: 实现 `src/js/app.js` 照片墙部分**

- `const DATA = window.__MEMORY_DATA__; if (!DATA) return;` 常量 `photos/chapters/site`；`const state = { filter: 'all', lbIndex: -1 }`；小工具 `$`, `$$`, `el(tag, attrs, children)`（或模板字符串 + escape）、`byId`、`srcsetOf(photo)`。
- `renderWall()`：生成所有卡片写入 `#wall-grid`（使用 DOM API 或 `innerHTML` + 已转义的文本；caption/alt 必须转义 HTML）。
- `countLabel(slug)` 按 Interfaces 规则。
- `applyFilter(slug, { animate = true, updateURL = true } = {})`：非法 slug 归一为 `'all'`；设置 `.tab` 激活态/`aria-pressed`；逐卡片 `card.hidden = !(slug === 'all' || card.dataset.chapter === slug)`；更新 `#wall-count`；`syncURL()`；若有动画且 `window.gsap && !reducedMotion` 且不是首次渲染，则对可见卡片做一次轻量 `gsap.fromTo(cards, {opacity:0, y:12}, {opacity:1, y:0, duration:.35, stagger:.02, overwrite:true, clearProps:'opacity,transform'})`（Task 9 升级为 Flip，可选）。
- `syncURL()`：`new URL(location.href)`；slug === 'all' 时 `delete searchParams.chapter`，否则 `set('chapter', slug)`；`history.replaceState(null, '', url)`。
- `readInitialFilter()`：从 `URLSearchParams` 取 `chapter`；合法且非 all 时 `applyFilter(slug, { animate:false, updateURL:false })` 并在 `requestAnimationFrame` 后把 `#wall` 滚入视口；非法/空值则移除参数（`syncURL` 由 `applyFilter('all', {animate:false})` 完成）。
- 绑定：`#wall-tabs` 点击委托（`.tab`）；`.hero-index-item[data-chapter-link]` 点击 → `applyFilter(slug)`（不阻止默认锚点跳转，让浏览器滚到 `#wall`）。
- `const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;`
- `init()` 调用 `renderWall(); bindFilters(); readInitialFilter();`（后续任务在此追加）。

- [ ] **Step 5: 追加 `src/css/main.css` 照片墙样式**

- `#wall`：`max-width:1440px; margin-inline:auto; padding:88px clamp(16px,4vw,64px) 40px`；`.wall-head` 两端对齐；`.wall-title` 用 `CM Serif` 900、`clamp(36px,5vw,72px)` + 小号英文 `THE WALL`（`letter-spacing:.28em; font-size:12px; color:var(--ink-muted)`）；`.wall-count` 小字次级墨色。
- `.wall-tabs`：flex wrap、`gap:6px 26px`、底部分割线 1px `--rule`；`.tab` 透明背景无边框、`min-height:44px; padding:8px 2px; font-size:14px; letter-spacing:.04em; color:var(--ink-muted); cursor:pointer; position:relative`；hover 变墨色；`.tab-count{font-size:11px; margin-left:5px; opacity:.75}`；`.tab.is-active{color:var(--ink); font-weight:700}`，`.tab.is-active::after{content:""; position:absolute; left:-2px; right:-4px; bottom:6px; height:7px; background:var(--accent); opacity:.9; transform:rotate(-1.2deg); z-index:-1}`（或用 `background:linear-gradient` 下划红线；二选一，保证激活态清楚）；focus-visible `outline:2px solid var(--accent); outline-offset:3px`。
- `.wall-grid`：`columns:4; column-gap:32px; margin-top:36px`；`@media (max-width:1279px){columns:3; column-gap:26px}`；`@media (max-width:1023px){columns:2; column-gap:20px}`；`@media (max-width:639px){columns:2; column-gap:12px; margin-top:24px}`。
- `.card`：`break-inside:avoid; margin:0 0 34px`（手机 22px）；`.card-btn` 全宽按钮样式重置（`display:block; width:100%; padding:0; border:0; background:none; text-align:left; cursor:pointer; font:inherit; color:inherit`）；`.card-media{display:block; max-width:var(--card-max, none); overflow:hidden; background:var(--rule); border-radius:2px}` + `background-size:cover` 用 LQIP 由 JS 内联 `background-image`；`.card-media img{display:block; width:100%; height:auto; transition:transform .35s ease, filter .35s ease}`；`.card-btn:hover .card-media img{transform:scale(1.02); filter:brightness(1.03)}`；`.card-btn:focus-visible{outline:2px solid var(--accent); outline-offset:4px}`；`.card-cap{display:block; padding-top:9px; font-size:13px; line-height:1.5}`；`.card-no{font-family:ui-monospace,Consolas,monospace; font-size:11px; letter-spacing:.06em; color:var(--ink-muted); margin-right:8px}`；`.card-chapter{color:var(--green); font-size:12px; margin-right:8px}`；`.card-text{display:block; font-family:"CM Hand"; font-size:15px; color:var(--ink); margin-top:3px}`（`small` 卡片：`.card.is-small .card-text{font-size:14px}`）。`@media (hover:none)` 取消 hover 位移。

- [ ] **Step 6: 构建 + 跑测试（含 build/assets/content 回归）**

Run: `python scripts/subset_fonts.py && node scripts/build.mjs && node --test tests/` → 全部 PASS。用 Playwright 截 1440 与 390 的照片墙截图存 `reports/screenshots/`，目视检查列宽、卡片间距、激活红线、图注换行。

- [ ] **Step 7: Commit**

```bash
git add src/js/app.js src/css/main.css tests/e2e-helpers.mjs tests/e2e-gallery.test.mjs
git commit -m "feat: masonry photo wall with chapter filter and URL sync"
```

---

### Task 6: 「正在放映」自动滚动照片带

**Files:**
- Create: `tests/e2e-film.test.mjs`
- Modify: `src/js/app.js`, `src/css/main.css`

**Interfaces:**
- Produces（DOM 契约）：`#film`；`.film-row--a` / `.film-row--b` 内各一个 `.film-track`，每个 track 含两个 `.film-group`（第二个 `aria-hidden="true"`），每 group 含 N 个 `<button type="button" class="film-item" data-id="p01" aria-label="查看大图：<caption>">`（克隆组按钮 `tabindex="-1"`）包 `<img alt="" loading="lazy" decoding="async" width height src=thumb.src srcset sizes="320px" style="aspect-ratio:w / h">`；`#film-toggle`（`aria-pressed` 表示**已暂停**；播放中 `aria-pressed=false` 文本 `暂停`，暂停时 `aria-pressed=true` 文本 `播放`）；暂停态 `#film.is-paused`；CSS 变量 `--film-duration` 设在 `.film-track` 上。

- [ ] **Step 1: 写失败测试 `tests/e2e-film.test.mjs`**

1. `structure`：两排各 2 个 `.film-group`（第二个 `aria-hidden="true"`）；`.film-row--a` 第一组 `.film-item` 数 === N；`diag` 空。
2. `animating`：`getComputedStyle(track).animationName !== 'none'` 且 `parseFloat(animationDuration) >= 60`；A、B 两排 `animationName` 不同（方向相反）。
3. `toggle pauses and resumes`：初始 `#film-toggle` 文本 `暂停`、`aria-pressed="false"`；点击后 `#film.is-paused` 存在、track `animationPlayState === 'paused'`、按钮文本 `播放`、`aria-pressed="true"`；再点击恢复 `running`、`暂停`。
4. `hover pauses a row`：`hover('.film-row--a .film-item >> nth=2')` → `.film-row--a .film-track` 计算 `animationPlayState === 'paused'`；`page.mouse.move(10, 10)` 后回到 `running`。
5. `reduced motion starts paused, can be played`：`reducedMotion:'reduce'` 打开 → `#film.is-paused` 存在、文本 `播放`；点击后 `is-paused` 移除且 `running`。

- [ ] **Step 2: 运行确认失败**。

- [ ] **Step 3: 实现 `app.js` 照片带**

- `renderFilmstrip()`：为 A、B 两排各自创建 `.film-track`，用 `document.createElement` 生成两个 group（第二组 `aria-hidden`、按钮 `tabindex="-1"`），`img` 带 `srcset`（thumb + mid 若存在）与 `sizes="320px"`、LQIP 作 `background-image`；把 group 追加进对应 `.film-track`。
- `initFilmstrip()`：对两排 track 计算 `groupWidth = group.getBoundingClientRect().width`（因有 width/height 与 aspect-ratio，加载前即可量）→ `duration = Math.max(60, groupWidth / 38)` 秒 → `track.style.setProperty('--film-duration', duration + 's')`；`setFilmPaused(paused)` 切换 `#film.is-paused`、按钮 `aria-pressed` 与文本；初始 `reducedMotion` 时暂停；`#film-toggle` 点击取反；`window.addEventListener('resize')`（去抖 150ms）重算 duration（保留暂停状态）。
- 照片带按钮的点击打开灯箱在 Task 7 绑定（本任务不绑定点击）。

- [ ] **Step 4: 追加 CSS**

- `#film{background:var(--film-bg); color:var(--film-ink); padding:56px 0 64px; margin-top:24px; overflow:hidden; position:relative; z-index:1}`；`.film-head{max-width:1440px; margin:0 auto 28px; padding:0 clamp(16px,4vw,64px); display:flex; align-items:center; gap:18px}`；`.film-title{font-family:"CM Sans"; font-weight:700; font-size:14px; letter-spacing:.22em; margin:0; display:flex; align-items:center; gap:10px}`；`.film-dot{width:8px; height:8px; border-radius:50%; background:var(--accent); box-shadow:0 0 0 3px rgba(178,58,46,.28)}`；`.film-toggle{min-height:40px; padding:6px 16px; background:transparent; color:var(--film-ink); border:1px solid rgba(243,238,229,.4); border-radius:0; font:inherit; font-size:13px; cursor:pointer}` hover 反白（`background:var(--film-ink); color:var(--film-bg)`），focus-visible 金色轮廓；`.film-hint{margin-left:auto; font-size:12px; letter-spacing:.08em; color:rgba(243,238,229,.6)}`。
- `.film-rows{display:flex; flex-direction:column; gap:14px}`；`.film-row{overflow:hidden}`；`.film-track{--film-h:220px; display:flex; width:max-content; animation:film-left var(--film-duration, 120s) linear infinite; will-change:transform}`；`.film-row--b .film-track{animation-name:film-right}`；`.film-group{display:flex; gap:14px; padding-right:14px}`；`.film-item{flex:none; display:block; padding:0; border:0; background:var(--rule); border-radius:2px; overflow:hidden; cursor:pointer; line-height:0}`；`.film-item img{display:block; height:var(--film-h); width:auto; max-width:none}`；`.film-item:focus-visible{outline:2px solid var(--gold); outline-offset:3px}`；`.film-item:hover img{filter:brightness(1.06)}`；`@keyframes film-left{to{transform:translateX(-50%)}}`；`@keyframes film-right{from{transform:translateX(-50%)} to{transform:translateX(0)}}`；`.film-row:hover .film-track, .film-row:focus-within .film-track, #film.is-paused .film-track{animation-play-state:paused}`；媒体查询 `≤1023px --film-h:180px`，`≤639px --film-h:150px; gap:10px; padding-right:10px`；`prefers-reduced-motion` 不额外覆盖（由 JS 初始暂停保证可用）。

- [ ] **Step 5: 构建 + 跑全部测试**（`node --test tests/`）→ PASS；截图查看深浅区块衔接。

- [ ] **Step 6: Commit**

```bash
git add src/js/app.js src/css/main.css tests/e2e-film.test.mjs
git commit -m "feat: auto-scrolling film strip with pause control"
```

---

### Task 7: 灯箱（大图、键盘、触摸、下载原图）

**Files:**
- Create: `tests/e2e-lightbox.test.mjs`
- Modify: `src/js/app.js`, `src/css/main.css`

**Interfaces:**
- Consumes: 灯箱 `<dialog id="lightbox">` 骨架（Task 4）；卡片 `.card-btn`、照片带 `.film-item`。
- Produces（行为契约）：`openLightbox(id, triggerEl)`；索引 `state.lbIndex` 在全部可见照片（photos.js 顺序）上循环（末张下一张 → 第一张；第一张上一张 → 末张）；打开时 `document.documentElement.classList.add('lb-open')`、`dialog.showModal()`、若 `lenis` 存在则 `lenis.stop()`；关闭时移除 `lb-open`、`lenis?.start()`、焦点回到 `triggerEl`（若已不可见则回到当前激活 tab）。灯箱按钮文本：`#lb-play` 初始 `自动放映`；`#lb-download` 文本 `下载原图` 且 `href = photo.original`、`download = photo.downloadName`；`#lb-no` = `NO.07`；`#lb-chapter` = `02 运动会`；`#lb-caption` = caption；`#lb-img` 的 `src` 取 `large ?? mid ?? thumb`，`alt = photo.alt`。

- [ ] **Step 1: 写失败测试 `tests/e2e-lightbox.test.mjs`**

1. `card opens lightbox with matching info`：点 `[data-id="p02"] .card-btn` → `#lightbox[open]`、`html.lb-open`；`#lb-no==='NO.02'`；`#lb-chapter` 含章节名；`#lb-caption` === caption；`#lb-img` 的 `src` 含 `assets/photos/p02-`、`alt` === alt；`#lb-download` href 以 `/originals/p02.<ext>` 结尾且 `download` === `回忆册-NO.02-p02.<ext>`。
2. `arrows navigate and wrap`：从 p02 起 `ArrowRight` → p03；`ArrowLeft` ×2 → p01；再 `ArrowLeft` → 末张（`NO.<N>`）。
3. `rapid ArrowRight x3 advances exactly 3`。
4. `Escape closes, restores focus, unlocks scroll`：`page.focus` p02 卡片按钮 + `Enter` 打开；`Escape` → dialog 关闭、`html` 无 `lb-open`、`document.activeElement` 是该卡片按钮；`page.mouse.wheel(0, 600)` 后 `window.scrollY` 发生变化（滚动解锁）。
5. `download link & visible text`：`#lb-download` 文本 `下载原图`，可见。
6. `backdrop closes, image click keeps open`：点击 dialog 左上角（如 x=8,y=8）关闭；重新打开后点 `#lb-img` 仍保持打开。
7. `tallest & widest photos fit the viewport`（在 390×844 视口跑）：对数据里 `h/w` 最大与 `w/h` 最大的两张，打开后 `#lb-img` 的 `boundingBox()` 满足 `width <= viewport.width`、`height <= viewport.height - 0`，且 `naturalWidth > 0`。
8. `film item opens same photo`：点 `.film-row--a .film-group:first-child .film-item[data-id="p03"]` → dialog 打开且 `#lb-no==='NO.03'`。

- [ ] **Step 2: 运行确认失败**。

- [ ] **Step 3: 实现 `app.js` 灯箱**

- 变量：`let lenis = null;`（Task 9 赋值）、`let lastTrigger = null;`、`const dialog = $('#lightbox');`。
- `openLightbox(id, trigger)`：找到索引；`lastTrigger = trigger || document.activeElement`；`showPhoto(index)`；`dialog.showModal()`；`document.documentElement.classList.add('lb-open')`；`if (lenis) lenis.stop()`。
- `showPhoto(index, { direction } = {})`：`state.lbIndex = (index + photos.length) % photos.length`；更新 `#lb-img`（先设新 src、alt；`large ?? mid ?? thumb`）、`#lb-no`、`#lb-chapter`（`${chapterNo} ${chapterName}`）、`#lb-caption`、`#lb-download`（href/download）；预加载 i±1 的图片（`new Image().src = ...`）；Task 8 的 UI 更新（ticks 等）在 Task 8 加。
- 事件：`#wall-grid` 点击委托 `.card-btn` → `openLightbox(card.dataset.id, btn)`；`.film-rows` 点击委托 `.film-item:not([aria-hidden="true"] .film-item)`（更稳：排除 `closest('.film-group[aria-hidden="true"]')` 的项）→ `openLightbox(btn.dataset.id, btn)`；`#lb-prev`/`#lb-next` 点击；`dialog` 的 `keydown`：`ArrowRight`→next、`ArrowLeft`→prev（阻止默认），`Space` 留给 Task 8；`dialog` 的 `click`：`event.target === dialog` 时关闭；`#lb-close` 点击关闭；`dialog.addEventListener('close', ...)`：移除 `lb-open`、`if (lenis) lenis.start()`、若 `lastTrigger && lastTrigger.isConnected && lastTrigger.offsetParent !== null` 则 `lastTrigger.focus({ preventScroll: true })`，否则聚焦当前激活的 `.tab`；`lastTrigger = null`。
- 触摸滑动：`#lb-stage` 上 `pointerdown/pointerup`（记录 `clientX`，水平位移 > 48px 且大于垂直位移时 prev/next）。鼠标拖动不误触：仅 `pointerType === 'touch'`。

- [ ] **Step 4: 追加灯箱 CSS**

- `html.lb-open{overflow:hidden}`；`dialog.lightbox{position:fixed; inset:0; width:100vw; height:100dvh; max-width:none; max-height:none; margin:0; padding:0; border:0; background:rgba(18,16,14,.94); color:var(--film-ink)}`；`dialog.lightbox::backdrop{background:rgba(18,16,14,.6)}`；`.lb-shell{height:100%; display:grid; grid-template-rows:auto auto 1fr auto; padding:clamp(12px,2vw,24px)}`。
- `.lb-top{display:flex; justify-content:space-between; align-items:center}`；`.lb-meta{font-size:12px; letter-spacing:.12em; display:flex; gap:14px; margin:0}`；`.lb-no{font-family:ui-monospace,Consolas,monospace; color:var(--gold)}`；`.lb-icon{width:44px; height:44px; font-size:26px; line-height:1; background:transparent; color:var(--film-ink); border:1px solid rgba(243,238,229,.35); border-radius:0; cursor:pointer}` hover 反白；focus-visible 金色轮廓。
- `.lb-ticks{display:flex; gap:4px; margin:10px 0}`（Task 8 填入 `.lb-tick`；此处先建基础样式：`.lb-tick{flex:1; height:2px; background:rgba(243,238,229,.22)}`，`.lb-tick.is-current{background:var(--gold)}`，`.lb-tick.is-done{background:rgba(200,161,90,.55)}`）。
- `.lb-stage{position:relative; min-height:0; display:flex; align-items:center; justify-content:center}`；`.lb-img{max-width:100%; max-height:100%; width:auto; height:auto; object-fit:contain; display:block; background:rgba(243,238,229,.06)}`；注意 `.lb-stage` 高度由 grid `1fr` 给且 `min-height:0`，`.lb-img` 用 `max-height:100%` 约束在 stage 内（确保 `dialog` 高度 `100dvh` 且 shell 不撑破：给 `.lb-shell{min-height:0; overflow:hidden}`、`.lb-stage{overflow:hidden}`）。
- `.lb-arrow{position:absolute; top:50%; transform:translateY(-50%); width:44px; height:60px; background:rgba(18,16,14,.35); color:var(--film-ink); border:1px solid rgba(243,238,229,.25); font-size:22px; cursor:pointer; border-radius:0}`；prev `left:0`、next `right:0`；hover 反白；移动端箭头可缩为 40×52 但仍要 44px 最小触控尺寸（保持 44×56）。
- `.lb-bottom{display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:12px 24px; padding-top:12px}`；`.lb-status{margin:0; min-height:1.2em; font-size:12px; letter-spacing:.12em; color:var(--gold)}`；`.lb-caption{margin:0; font-family:"CM Hand"; font-size:clamp(15px, 1.8vw, 20px); text-align:center}`；`.lb-actions{display:flex; gap:10px; justify-content:flex-end}`；`.lb-btn{display:inline-flex; align-items:center; min-height:44px; padding:8px 18px; border:1px solid var(--film-ink); border-radius:0; background:transparent; color:var(--film-ink); font:inherit; font-size:14px; text-decoration:none; cursor:pointer; transition:background .2s, color .2s}` hover/`aria-pressed="true"` 反白（`background:var(--film-ink); color:var(--film-bg)`）；focus-visible 金色轮廓；`.lb-btn--primary` 或 `#lb-download{background:var(--accent); border-color:var(--accent); color:#fff}` hover `var(--accent-ink)`。
- `@media (max-width:767px)`：`.lb-shell{padding:10px 12px 14px}`；`.lb-bottom{grid-template-columns:1fr; gap:8px; text-align:center}`；`.lb-caption{order:-1}`；`.lb-actions{justify-content:center}`；`.lb-arrow{width:44px; height:52px}`。
- `@media (prefers-reduced-motion: reduce)` 下灯箱无过渡（Task 9 统一处理 `*` 过渡降级）。

- [ ] **Step 5: 构建 + 跑全部测试**（`node --test tests/`）→ PASS；手动在 390×844 与 1440×900 截图灯箱，检查图注、按钮、箭头不挡图。

- [ ] **Step 6: Commit**

```bash
git add src/js/app.js src/css/main.css tests/e2e-lightbox.test.mjs
git commit -m "feat: accessible lightbox with keyboard, swipe and original download"
```

---

### Task 8: 自动放映（Ken Burns、进度刻度、暂停/继续、结束与重播）

**Files:**
- Create: `tests/e2e-autoplay.test.mjs`
- Modify: `src/js/app.js`, `src/css/main.css`

**Interfaces:**
- Produces（行为契约）：`AUTOPLAY_MS = Number(document.body.dataset.autoplayMs) || site.autoplay_ms || 5000`（在每次开始自动放映时读取，方便测试把 `body.dataset.autoplayMs` 改小）；`#lb-ticks` 内 N 个 `<span class="lb-tick">`；状态机 `state.play = 'idle' | 'playing' | 'paused' | 'ended'`；按钮文本：idle `自动放映`（`aria-pressed="false"`）、playing `暂停`（`true`）、paused `继续`（`true`）、ended `重播`（`false`）；`#lightbox.dataset.ended = 'true'` 仅 ended 态；`#lb-status` 文本：playing/paused 时 `""` 或暂停时 `"已暂停"`，ended 时 `放映结束`；`#lb-img` 在 playing 时带类 `is-kenburns`（reduce 下不加）；手动翻页（按钮或方向键）在自动放映活动期间重置计时器并保持播放（paused 时保持暂停并换图）；结束停在最后一张不循环；重播从第一张重新开始播放。

- [ ] **Step 1: 写失败测试 `tests/e2e-autoplay.test.mjs`**（每个用到自动放映的测试先 `await page.evaluate(() => { document.body.dataset.autoplayMs = '220'; })`）

1. `advances and ends with 放映结束/重播`：打开倒数第二张（点其卡片）→ 点 `#lb-play`（文本 `自动放映`）→ 等 450ms → `#lb-no` 为最后一张 `NO.<N>`；再等 500ms → `dataset.ended==='true'`、`#lb-status` 含 `放映结束`、`#lb-play` 文本 `重播`；再等 500ms 仍为最后一张；点 `#lb-play` → `#lb-no==='NO.01'`、文本 `暂停`、`dataset.ended` 不存在、`#lb-status` 为空。
2. `pause/resume by button and Space; single timer`：打开 p01、开始放映 → 立刻点按钮（变 `暂停`？注意：点击后正在 playing → 按钮变 `暂停`；再点 → `继续`）→ 等 450ms 仍为 p01 且按钮文本 `继续`；按 `Space` 继续 → 等 450ms → 为 p02 且按钮 `暂停`。另：连点 `#lb-play` 两次（开始→暂停）再 `Space` 继续，450ms 后只前进一步（无叠加计时器）。
3. `manual navigation resets timer and keeps playing`：p01 开始放映 → 立刻 `ArrowRight` → `NO.02`、按钮仍 `暂停`；等 450ms → `NO.03`（若计时器未重置，会在 220ms 时就已推进两次——所以断言此时恰为 `NO.03` 而不是更后）。
4. `kenburns only when motion allowed`：正常模式 playing 时 `#lb-img.is-kenburns` 存在且 `getComputedStyle(img).animationName !== 'none'`；`reducedMotion:'reduce'` 下 playing 时无该类且仍会自动前进。
5. `ticks`：`#lb-ticks .lb-tick` 数 === N；打开 p01 时第 1 个 `.is-current`；开始放映并在 220ms 后第 2 个 `.is-current`。

- [ ] **Step 2: 运行确认失败**。

- [ ] **Step 3: 实现**

- `initTicks()`（灯箱初始化时一次）：按 photos 数量生成 `.lb-tick`。
- `setPlayState(next)`：统一更新按钮文本/`aria-pressed`、`dialog.dataset.ended`、`#lb-status`、img 的 `is-kenburns`（playing 且非 reducedMotion 时加；每次加之前 `img.classList.remove('is-kenburns'); void img.offsetWidth;` 再添加以重启动画）。
- `scheduleNext()`：`clearTimeout(playTimer)`；`playTimer = setTimeout(() => { if (state.lbIndex >= photos.length - 1) { setPlayState('ended'); return; } showPhoto(state.lbIndex + 1, { direction: 1 }); scheduleNext(); }, AUTOPLAY_MS)`。
- `startPlay()`：若已在最后一张且 ended → 先 `showPhoto(0)`；`setPlayState('playing')`；`scheduleNext()`。
- `pausePlay()` / `resumePlay()`；`stopPlay()`（`clearTimeout`、`state.play='idle'`、更新 UI；关闭灯箱时调用）。
- `updateTicks()` 在 `showPhoto` 内调用：索引 `< lbIndex` → `is-done`，=== → `is-current`，其余清除。
- `#lb-play` 点击：idle→startPlay；playing→pausePlay；paused→resumePlay；ended→`showPhoto(0)` 后 startPlay。
- `dialog keydown`：`Space`（`e.code === 'Space'`）→ `preventDefault()`；playing→pausePlay，paused→resumePlay（idle 时等同点击开始？为简单：idle 时也 `startPlay()`）；ended 时等同重播。
- 手动 next/prev/滑动/方向键期间若 `state.play === 'playing'`：`showPhoto(...)` 后 `scheduleNext()` 重置计时；若 `paused`：仅换图，保持 paused；idle/ended 时手动换图 → 回到 idle（`setPlayState('idle')`）。
- 关闭灯箱（`close` 事件）→ `stopPlay()`。
- CSS：`#lb-img.is-kenburns{animation:lb-kenburns var(--autoplay-ms, 5000ms) linear forwards}`；`@keyframes lb-kenburns{from{transform:scale(1)} to{transform:scale(1.06)}}`；`setPlayState` 时设置 `img.style.setProperty('--autoplay-ms', AUTOPLAY_MS + 'ms')`；`.lb-status` 已存在；`#lb-play` 的 `aria-pressed` 反白样式沿用 Task 7；`.lb-tick` 已在 Task 7。

- [ ] **Step 4: 构建 + 跑全部测试** → PASS；截图自动放映中的灯箱（含刻度/按钮）。

- [ ] **Step 5: Commit**

```bash
git add src/js/app.js src/css/main.css tests/e2e-autoplay.test.mjs
git commit -m "feat: auto slideshow with ken burns, ticks, pause/resume and replay"
```

---

### Task 9: 动效与平滑滚动（GSAP + ScrollTrigger + Flip + Lenis）

**Files:**
- Create: `tests/e2e-motion.test.mjs`
- Modify: `src/js/app.js`, `src/css/main.css`

**Interfaces:**
- Produces：`initMotion()`；`lenis` 实例在 motion 可用且非 reduced 时创建（供灯箱 stop/start）；`html` 由 Lenis 自动加 `.lenis` 类；`applyFilter` 在动画可用时用 Flip（`window.Flip && window.gsap`），否则退回淡入（Task 5 已有）或直接切换。所有库访问前做 `typeof gsap !== 'undefined'` 之类的守卫；`init()` 各模块均不得因某库缺失抛出。

- [ ] **Step 1: 写失败测试 `tests/e2e-motion.test.mjs`**

1. `lenis when allowed, not under reduced motion`：正常打开 → `document.documentElement.classList.contains('lenis') === true`；`reducedMotion:'reduce'` → 为 false，且所有 `.card` 计算 `opacity === '1'`、`#film.is-paused` 存在。
2. `anchor & chapter links`：点 `.hero-cta` → 等 1200ms → `#film` 的 `getBoundingClientRect().top` 在 `[-8, innerHeight*0.5]` 内；点 `.hero-index-item[data-chapter-link="sports"]` → 等 1400ms → sports 过滤生效且 `#wall` 顶部进入视口（`top` 在 `[-8, innerHeight*0.4]`）。
3. `vendor scripts blocked still works`：`block: ['**/vendor/*.js']` → 页面加载后 `.card` 数 === N、`#film .film-item` > 0、点卡片能打开 `#lightbox[open]`；`diag.external` 为空、`diag.pageErrors` 为空。
4. `filter with Flip ends consistent & cards visible`：点 stage → 等 900ms → 可见卡片均 stage、计算 `opacity === '1'`；再点 all → 等 900ms → N 张全部可见且 `opacity === '1'`。
5. `hero title & wall cards visible after intro`：加载后等 1300ms → `.hero-title-line` 第一行计算 `opacity === '1'` 且 `transform` 为 `none`（或 matrix 等价于无位移）；滚到 `#wall` 后等 900ms，首批 `.card` `opacity === '1'`。

- [ ] **Step 2: 运行确认失败**（Lenis 尚未初始化等）。

- [ ] **Step 3: 实现 `initMotion()` 并接入 `init()`**

- `const canGsap = typeof gsap !== 'undefined'; const canST = canGsap && typeof ScrollTrigger !== 'undefined'; const canFlip = canGsap && typeof Flip !== 'undefined'; const canLenis = typeof Lenis !== 'undefined';` 若 `reducedMotion` → 直接 return（不初始化任何动画；不加 `.lenis`）。
- Lenis：`lenis = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true })`；与 GSAP 协同：`lenis.on('scroll', ScrollTrigger.update)`（若有 ST）；`gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);`（若无 GSAP 则 `requestAnimationFrame` 循环调 `lenis.raf`）。Lenis 失败时 try/catch 置 `lenis = null`。
- 锚点平滑滚动：document 点击委托 `a[href^="#"]` → 目标存在时 `e.preventDefault(); lenis.scrollTo(target, { duration: 1.1 })`（并 `history.replaceState` 设 hash 可选）；无 Lenis 时交给原生 `scroll-behavior:smooth`（reduced 时为 auto）。
- Hero 入场：`gsap.timeline({ defaults:{ ease:'power3.out', duration:.7 } })` 依次 `.hero-title-line`（`y:28, opacity:0, stagger:.08`）、`.hero-sub`、`.hero-meta`、`.hero-cta`（`y:12, opacity:0`，错开）、`.hero-figure`（`scale:1.03, opacity:0 → 1`, `clearProps:'transform'`）、`.hero-caption`、`.hero-index`（总时长 ≤ ~1.1s）。若 `canGsap` 为假跳过（CSS 默认可见，无需额外处理）。
- 滚动显现（`canST`）：`#film .film-head`、`.wall-head`、`.wall-tabs`、`.ending-title/.ending-text/.ending-notice`：`gsap.from(el, { y:24, opacity:0, duration:.6, ease:'power2.out', scrollTrigger:{ trigger: el, start:'top 88%', once:true } })`；卡片用 `ScrollTrigger.batch('.card', { start:'top 92%', once:true, onEnter: batch => gsap.fromTo(batch, { y:18, opacity:0 }, { y:0, opacity:1, duration:.5, stagger:.05, overwrite:true, clearProps:'opacity,transform' }) })`——注意：被隐藏（filter）的卡片不参与；`applyFilter` 之后对可见卡片调用 `ScrollTrigger.refresh()`（或直接让 Flip 动画结束后 clearProps）。为避免筛选后卡片因未触发过 batch 而停留在 opacity 0：不要用 `gsap.set` 预隐藏卡片，只用 `fromTo` onEnter（未进入视口的卡片保持可见的默认态，进入视口时才从 0→1）；`once:true`。简化实现：可不预隐藏，确保任何情况下计算最终 opacity 为 1。
- 筛选 Flip（`canFlip` 时）：在 `applyFilter` 中——记录 `const cardsArr = [...grid.querySelectorAll('.card')]`；若动画条件满足：`const st = Flip.getState(cardsArr)`；执行显隐切换与计数/URL 更新；然后 `Flip.from(st, { duration:.45, ease:'power2.out', scale:true, absolute:true, stagger:{ each:.015, from:'start' }, onEnter: els => gsap.fromTo(els, { opacity:0, scale:.96 }, { opacity:1, scale:1, duration:.3 }), onLeave: els => gsap.to(els, { opacity:0, scale:.96, duration:.22 }), onComplete: () => ScrollTrigger?.refresh?.() })`。若 Flip 不可用：沿用 Task 5 的 `gsap.fromTo` 淡入（需 `cardsArr.filter(c => !c.hidden)`）。如果 Flip 在多列瀑布流上出现位置错乱（目视截图确认），可退回淡入方案，但必须保持第 4 条测试通过。
- `init()` 顺序：`renderWall(); renderFilmstrip(); bindFilters(); bindLightbox(); initFilmstrip(); readInitialFilter(); initMotion();`（注意 `readInitialFilter` 在 `initMotion` 之前跑，保证首帧状态正确；`applyFilter` 的 Flip 动画在 `readInitialFilter` 时因 `animate:false` 不触发）。

- [ ] **Step 4: 构建 + 跑全部测试** → PASS；在 1440 与 390 下实际滚一遍（Playwright 截图序列），确认无卡顿错位、无元素停在半透明。

- [ ] **Step 5: Commit**

```bash
git add src/js/app.js src/css/main.css tests/e2e-motion.test.mjs
git commit -m "feat: gsap intro, scroll reveals, flip filter transitions and lenis smooth scroll"
```

---

### Task 10: 响应式打磨、可访问性、README 与验收

**Files:**
- Create: `tests/e2e-responsive.test.mjs`, `README.md`
- Modify: `src/css/main.css`、`src/index.html`、`src/js/app.js`（按需）

**Interfaces:**
- 验收命令：`npm run all && npm test`（全绿）；截图存 `reports/screenshots/`。

- [ ] **Step 1: 写 `tests/e2e-responsive.test.mjs`**

1. `no horizontal overflow at 390/768/1024/1440`：每个宽度新开 page → 加载 → 等 1200ms → `document.documentElement.scrollWidth <= window.innerWidth + 1`；滚到 `#wall` 后再测一次；保存整页截图 `reports/screenshots/wall-<w>.png`（先回顶部再截）与 Hero 截图 `reports/screenshots/hero-<w>.png`。
2. `hero & ending visible at all widths`：`#hero-title` 可见、`#hero-title` 的 boundingBox 宽度 ≤ 视口宽；`.hero-img` `naturalWidth > 0`；`#ending-title` 文本 `未完待续`；页脚含 `仅限同学之间留念，请勿外传。`。
3. `no-JS fallback`（`js:false`）：`#hero-title` 文本含 `山水一程` 与 `后会仍有期`；`.hero-img` `naturalWidth > 0`；`.noscript-list img` 数 === N；`#ending` 文案可见。
4. `touch targets ≥ 44px on mobile (390)`：`#film-toggle`、`.hero-cta`、每个 `.tab`、`#lb-close`、`#lb-prev`、`#lb-next`、`#lb-download`、`#lb-play` 的 boundingBox：高度 ≥ 44（宽高均 ≥ 44 的按钮：关闭/箭头/切换按钮；文字型 tab 只要求高度 ≥ 44）。测试时打开灯箱测灯箱按钮。
5. `lightbox functional on mobile`：390 下点卡片打开、`#lb-img` 可见、`#lb-download` 和 `#lb-play` 在视口内可点（boundingBox 在视口内）。

- [ ] **Step 2: 跑测试，按失败项改 CSS/JS**

打磨要点（逐条对照 spec §5、§8）：
- 触屏目标：`.tab{min-height:44px}`、`.film-toggle{min-height:44px; min-width:64px}`、`.hero-cta{min-height:48px}`、灯箱按钮 44px。
- 390 宽：Hero 标题不折成 4 行（`clamp` 与 `word-break:keep-all`）；书眉不换行溢出；主图胶带不出框（`left:-10px` 以内）；`.lb-caption` 不挤压按钮；照片墙 2 列间距 12px。
- 对比度：`--ink-muted` 只用于 ≥14px 文本或配合足够对比的背景；按钮文字白 on `--accent`（#B23A2E）对比 ≥ 4.5:1；灯箱暗底文字 `--film-ink` on `rgba(18,16,14,.94)` 达标；focus 一律 `outline:2px solid var(--accent)`（暗底用 `var(--gold)`）。
- `@media (prefers-reduced-motion: reduce){ *,*::before,*::after{ animation-duration:.001ms !important; animation-iteration-count:1 !important; transition-duration:.001ms !important; scroll-behavior:auto !important } }`——注意：此规则会把照片带动画压成 0；JS 已在 reduce 时默认暂停并加 `.is-paused`，用户手动播放时动画仍能"走"吗？`animation-duration:.001ms` 会让手动播放瞬间跳完——**不要**对 `.film-track` 套用该全局规则；改为只对 `#film:not(.is-manual)` 或仅对非照片带选择器降级：`@media (prefers-reduced-motion: reduce){ html{scroll-behavior:auto} .card-media img, .tab, .hero-cta, .lb-btn, .film-toggle{ transition-duration:.001ms !important } }`，照片带由 JS 的 `.is-paused` 默认暂停 + 手动播放时允许滚动（可把速度视为用户主动请求）。
- 键盘焦点可见性：所有可交互元素 `:focus-visible` 有 2px 轮廓；Skip link 第一个可聚焦。
- noscript 样式：`.noscript-list{list-style:none; padding:0; display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:24px}` 等，让无 JS 时也体面。

- [ ] **Step 3: 写 `README.md`**

包含：项目一句话简介与截图占位；目录结构；**常用命令**（`npm run fetch` / `assets` / `fonts` / `vendor` / `build` / `all` / `serve` / `test`）；**怎么改内容**（`content/site.json` 字段表：改班名/标题/主图/尾声文案/autoplay 间隔；`photos.json` 字段表：隐藏照片 `"hidden": true`、改图注/alt、调顺序 `p.id` 与 `no` 重新生成、新增照片步骤：把文件放 `raw/` 并在 `photos.json` 追加条目 → `npm run all`；换字体/新增特殊字后必须重跑 `npm run fonts`）；**部署**（`dist/` 整个目录上传任意静态托管：Cloudflare Workers Static Assets/Pages 或腾讯云 CloudBase 静态托管；无需环境变量、无服务端；建议配自有域名；上线前 `npm run all && npm test`）；**隐私与素材**（`raw/`、`dist/` 不入库；照片仅限同学留念、noindex；原图下载已去 EXIF）；**第二期预留**（数据模型、尾声文案替换点、`photos.json` 与未来上传接口字段一致）；**故障排查**（Playwright 路径 `PLAYWRIGHT_PATH`、字体子集超限、vendor 缺失时 `npm i -g gsap@3.15.0 lenis@1.3.25`）。

- [ ] **Step 4: 干净重建 + 全量测试**

```bash
npm run all
npm test
```
预期：`tests/` 下所有 `*.test.mjs` 全绿（content / pipeline / assets / build / e2e-gallery / e2e-film / e2e-lightbox / e2e-autoplay / e2e-motion / e2e-responsive）。查看 `reports/screenshots/` 四宽度截图：确认无横向滚动、文字不压人脸、纸纹/胶带/红线只出现在设计位置、每屏主角明确。

- [ ] **Step 5: 对照 spec §8 验收清单逐项核对**，把未通过项修到通过；对照 Review Focus 5 条确认都有测试覆盖并在最终提交信息中提及。

- [ ] **Step 6: 最终提交**

```bash
git add -A
git commit -m "feat: responsive polish, no-JS fallback, e2e suite and README"
git status   # 确认 raw/、dist/、assets/fonts/ 未被跟踪
```

---

## Self-Review（写计划时自查）

- **Spec 覆盖**：封面/书眉/胶带/章节索引 → T4；照片带 → T6；瀑布流+筛选+URL → T5；小图限制 → T5；灯箱（键盘/焦点/滚动锁/下载/触摸）→ T7；自动放映/刻度/Ken Burns/结束重播 → T8；动效/Lenis/降级 → T9；尾声/页脚/无上传按钮 → T4；`noindex` → T4；字体子集/vendor/派生图/EXIF → T3；内容清单/去重/图注规则 → T2；取图 → T1；响应式/无障碍/README/验收 → T10；第二期衔接备忘录 → README 与 spec §12。
- **类型一致性**：`photos.js` 字段（`id,no,chapter,chapterNo,chapterName,caption,alt,w,h,small,thumb,mid,large,lqip,original,ext,downloadName`）在 T4 产出、T5/T7/T8 消费；DOM 契约（`.card`、`.tab`、`#film-toggle`、`#lb-*`、`html.lb-open`、`#film.is-paused`、`.is-kenburns`）在各任务 Interfaces 中逐字一致；`startStaticServer(rootDir) → {url, close}`、`buildProject() → {outDir,count,heroId}`、`openPage(browser, baseUrl, opts) → {context,page,diag}` 三处签名前后统一。
- **Review Focus 对位**：RF1→T4/T5/T9；RF2→T5/T7/T8；RF3→T5/T7；RF4→T5/T6/T9；RF5→T7。
- **比例**：测试断言用要点列出，代码片段只保留契约签名与关键 JSON/命令；任务按"可独立验收的交付物"切分（内容 → 资产 → 壳 → 墙 → 带 → 灯箱 → 放映 → 动效 → 打磨）。
