# 异想天开的出题者 - 博客系统全套架构与配置指南

> 本文档详细记录了本博客的基础信息、开发环境、云端部署、网络协议与性能优化策略，供作者备忘及后续其他 AI Agent 快速熟悉项目上下文。

---

## 一、 博客基本信息

* **博客名称**：异想天开的出题者
* **座右铭 / Slogan**：怎样都行，别不快乐
* **专属顶级域名**：[https://ljx520.me/](https://ljx520.me/)（唯一正式地址；`www.ljx520.me` 以 301 永久跳转到根域，见第三节第 5 条）
* **备用/源站域名**：[https://2060490154-github-io.pages.dev/](https://2060490154-github-io.pages.dev/)
* **作者社交链接**：
  * **GitHub**：[https://github.com/2060490154](https://github.com/2060490154)
  * **哔哩哔哩**：[https://space.bilibili.com/629386398](https://space.bilibili.com/629386398)
* **代码仓库**：`git@github.com:2060490154/2060490154.github.io.git`（分支：`main`）
* **本地工作区目录**：
  * Linux（Arch 笔记本）：`/home/archer/Projects/blog`
  * Windows（主力机）：`C:\Users\Administrator\work\blog`
* **同步模型**：两台机器**都只与 GitHub 同步**，彼此不直连。`origin` 指向 GitHub，`pull.ff = only`（只允许快进，分叉时直接报错而不是生成合并提交）。

---

## 二、 技术栈与本地开发环境

* **核心框架**：[Astro v7.5.x](https://astro.build/)（采用静态构建模式 `output: "static"`）
* **基础主题**：AstroPaper 深度定制、汉化与优化版（2026-12-22 已将依赖栈升级至 Astro 7 / Tailwind 4）
* **Node.js 运行时**：v26.13.1（通过根目录下 `.node-version` 严格锁定，要求 `>=22.23.4`，保证本地与云端一致）
* **包管理器**：pnpm（仓库只保留 `pnpm-lock.yaml`；`package-lock.json` 已移除，避免两套锁文件互相漂移）。CI 与 Cloudflare Pages 均走 pnpm。
* **样式框架**：Tailwind CSS v4 + @tailwindcss/typography + @tailwindcss/vite（CSS-first 配置，主题 token 位于 `src/styles/base.css`）
* **内容集合**：Astro Content Layer API，配置文件位于 `src/content.config.ts`，使用 `glob()` loader
* **TypeScript / Lint**：TypeScript 6.0.x（`@astrojs/check` 与 `typescript-eslint` 暂未支持 TS 7）+ ESLint 10 + Prettier 3
* **离线字体与降级**：
  * **正文字体**：纯原生系统字体栈（macOS/iOS 苹方与 SFMono，Windows 微软雅黑与 Consolas，Linux 文泉驿微米黑与 Liberation Mono）。彻底移除外部 Google Fonts 网络依赖，0ms 渲染无闪烁。
  * **OpenGraph 本地字体**：`src/assets/fonts/regular.ttf` 与 `bold.ttf` 用于编译期 Satori 西文封面渲染；若标题/简介包含中文等非 ASCII 字符，优先读取可选的本地 `cjk-regular.ttf` / `cjk-bold.ttf`，否则自动按字符子集从 Google Fonts 拉取 `Noto Sans SC`（带 8s 超时与容错降级）。

### 常用本地命令
```bash
pnpm install       # 安装依赖（唯一锁文件 pnpm-lock.yaml）
pnpm dev           # 本地启动开发服务器 (http://localhost:4321)
pnpm build         # 类型检查 + 生产打包 (astro check && astro build，输出至 dist/)
pnpm preview       # 本地预览打包产物
pnpm new "标题"     # 生成文章骨架（见第六节第 1 条）
pnpm ship          # 提交 + 推送，触发 Cloudflare Pages 自动部署
pnpm flush         # 清 Cloudflare 边缘缓存（改老文章后才需要）
pnpm lint          # ESLint
pnpm format:check  # Prettier 校验（Windows 上会因 CRLF 误报，见第六节）
pnpm check         # 单独运行 TypeScript & Astro 模板诊断（pnpm build 也会自动执行）
```

---

## 三、 域名、DNS 与网络接入架构

```
[访客浏览器]
      │
      ▼ (HTTP/3 + Anycast 边缘网络)
[Cloudflare 全球边缘节点]  ──(命中 Cache Rule)──> 秒级直返 HTML (TTFB ~30-50ms)
      │ (未命中 / 静态文件)
      ▼
[Cloudflare Pages 源服务器] (自动拉取 GitHub 构建部署)
```

1. **域名注册**：Namecheap（通过 GitHub Student Developer Pack 领取的免费 `.me` 域名，有效期至 2027 年）。
2. **权威 Nameservers**（已完全托管至 Cloudflare）：
   * `chuck.ns.cloudflare.com`
   * `collins.ns.cloudflare.com`
3. **Cloudflare Zone 信息**：
   * 域名：`ljx520.me`
   * Zone ID：`32d9990ec4fe01e99cd72dd6ec276cdc`
   * 状态：`active`
4. **SSL / TLS 证书**：由 Cloudflare 自动签发并维护（Google Trust Services CA），开启强制 HTTPS 301 重定向；HSTS 由 `public/_headers` 全站下发（`max-age=15552000`，暂未启用 `includeSubDomains` 与 `preload`）。
5. **www 子域 301 到根域**：通过 Cloudflare **Bulk Redirects**（账户级 URL Forwarding）实现，源 `www.ljx520.me/` → 目标 `https://ljx520.me`，301、保留查询串与路径后缀。列表名 `www_to_apex`，规则位于 `http_request_redirect` 阶段。
   * **为什么不用 Redirect Rules**：`www.ljx520.me` 是 Pages 项目的自定义域，该主机名的请求**不经过** Zone 的 `http_request_dynamic_redirect` 阶段（实测同一条路径规则在根域立即生效、在 www 从不触发）。
   * **为什么不用 `_redirects`**：Cloudflare 官方明确不支持域名级重定向，该写法会被静默忽略。
   * Bulk Redirects 运行在 Pages 之前，是当前唯一有效且不需要改代码发版的方案；www 的 DNS 仍是 CNAME 到根域，无需改成文档里的 `A 192.0.2.1`。

---

## 四、 核心性能与缓存策略（已落地实操）

本项目经过多轮调优，实验室口径（Lighthouse 移动端）稳定在 99–100 分；真实用户口径见**第十节**——大陆 p75 的 TTFB 是 930ms，其中 844ms 是跨境 TCP+TLS 握手，站点服务端响应可以忽略，LCP p75 1.5s 已达 Core Web Vitals 良好线。

### 1. 边缘全站 HTML 缓存（Cache Rules）
* **规则配置**：在 Cloudflare 中配置了全站缓存规则（匹配 `http.host eq "ljx520.me"`）。
* **边缘 TTL**：选择 **`使用缓存控制标头（如果存在），否则绕过缓存`**。Cloudflare 免费版“忽略缓存标头、使用固定 TTL”模式最短只能选 2 小时，且实测边缘的 `stale-while-revalidate` 对 HTML 不生效；因此由 `public/_headers` 将边缘 `s-maxage` 拉长（列表/独立页/RSS **7 天 `604800s`**、文章页 **30 天 `2592000s`**），避免低流量节点频繁过期回源，并在发版后通过 `pnpm ship` / CI 自动清边缘缓存。
* **浏览器 TTL**：设置为 `接受源服务器 TTL`，实际由 `public/_headers` 的 `max-age` 控制。当前取值是按"跨境握手一次 ~840ms"倒推的：**文章页 3600s、列表页 300s**，让回访者在窗口期内**完全不发请求**；调短会让每次回访都重新付一次握手成本。
* **收益**：访客打开首页与文章时直接由最近的 Anycast 节点提供服务，首字节时间（TTFB）大幅下降。

### 2. 静态资源缓存分级（Immutable / 短 TTL）
* **配置文件**：`public/_headers`（打包后位于 `dist/_headers`）。
* **规则详情**（按页面类型分配 TTL；注意 Cloudflare Pages 会合并**所有**匹配规则的头，因此规则必须互不重叠）：
  ```http
  # 列表/导航页 —— 边缘驻留 7 天，发版后自动清缓存；浏览器留 5 分钟
  /
  /posts/
  /posts/page/*
  /tags/*
  /archives/
    Cache-Control: public, max-age=300, s-maxage=604800, stale-while-revalidate=86400

  # 文章详情页 —— 内容稳定，边缘常驻 30 天，浏览器留 1 小时
  /posts/:slug/
    Cache-Control: public, max-age=3600, s-maxage=2592000, stale-while-revalidate=604800

  # 独立页
  /about/
  /search/
    Cache-Control: public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400

  # 订阅与元数据
  /rss.xml
    Cache-Control: public, max-age=600, s-maxage=604800, stale-while-revalidate=86400

  /robots.txt
  /sitemap*
    Cache-Control: public, max-age=60, s-maxage=86400, stale-while-revalidate=86400

  # 构建产物（文件名含内容哈希）—— 1 年 immutable
  /_astro/*
    Cache-Control: public, max-age=31536000, immutable

  # public/assets 与 public/images 下的原样文件（文件名无哈希）—— 1 天
  # 注意：绝不能给这里加 immutable，否则换图后老访客一年都看不到新图
  /assets/*
  /images/*
    Cache-Control: public, max-age=86400

  # 静态图片
  /favicon.svg
  /astropaper-og.jpg
  /og.png
    Cache-Control: public, max-age=86400

  # Satori 构建期生成的 OG 分享图 —— 文件名随文章标题走，可长期驻留边缘
  /posts/*.png
    Cache-Control: public, max-age=86400, s-maxage=31536000

  # 全站安全与传输头 —— 只设置响应头，不带 Cache-Control，不参与上面的 TTL 推导
  /*
    Strict-Transport-Security: max-age=15552000
    Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'
    X-Frame-Options: DENY
    X-Content-Type-Options: nosniff
    Referrer-Policy: strict-origin-when-cross-origin
    Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  ```
* **注意**：`s-maxage` 控制边缘缓存时长，`max-age` 控制浏览器缓存时长（浏览器会忽略 `s-maxage`）。新增页面类型时要在这里显式加规则；**`/*` 只用来下发与缓存无关的响应头**（就是上面那块 HSTS / CSP），一旦 `/*` 里带了 `Cache-Control`，就会与所有具体规则叠加，TTL 变得不可预测。
* **注意**：`/posts/*.png` 是构建期由 Satori 生成的 OG 分享图（`src/pages/posts/[slug].png.ts`），并非仓库内静态文件。
* **收益**：带有哈希值的 CSS / JS 静态资源被访客浏览器永久存入磁盘，二次跳转时静态资源 0ms 秒读；HTML 在浏览器 TTL 窗口内直接命中本地缓存（文章 1 小时 / 列表 5 分钟），过期后由边缘节点重新下发。

### 3. 高级传输协议（Cloudflare 边缘开关）
* **HTTP/3 (QUIC)**：`开启`（基于 UDP 传输，消灭弱网与移动端队头阻塞）。
* **0-RTT 连接恢复**：`开启`（老访客跳过 TLS 握手）。
* **Early Hints (103)**：`开启`（提前指示浏览器并发加载 CSS）。
* **Brotli 极致压缩**：`开启`（比 Gzip 体积更小）。
* **Always Use HTTPS**：`开启`（2026-10-27）。避免访客敲裸域名时先吃一次 `http → https` 的 301 往返——在大陆这就是多付一次跨境连接。

### 4. 前端交互与加载提速
* **Speculation Rules 悬停预渲染 + 原生 CSS 视图过渡**：在 `Layout.astro` 注入 `eagerness: "moderate"` 的原生 `<script type="speculationrules">`（悬停 200ms 或轻触即预渲染目标页，而非 `immediate` 一次性全拉），同时用原生 CSS `@view-transition { navigation: auto; }` 替代 `<ViewTransitions />` 客户端路由，全站每页省去 ~19KB 路由 JS 并让 Chromium 点击切页实现 0ms 激活；不支持 Speculation Rules 的浏览器仍由 Astro Prefetch（卡片 `viewport`、导航 `hover`）兜底。
* **KaTeX 样式按需加载**：KaTeX CSS 与字体由 Vite 打包成本地 `_astro/` 资源（已移除 cdnjs 外链）。`PostDetails.astro` 用 `import katexCssHref from "katex/dist/katex.min.css?url"` 取资源地址，仅在正文含 `$...$` / `$$...$$` 时才插入 `<link>`。注意：Astro 会把组件里静态 `import` 的 CSS 提升到共享 chunk，所以「条件渲染一个承担 import 的组件」是无效的，必须走 `?url` 才能真正按文章拆包。实测无公式的文章页不再加载这 28KB。
* **评论区点击加载**：`src/components/Comments.astro` 使用 giscus 官方原生脚本（无 React）。默认只渲染一个「想说点什么？点击加载评论」按钮，**读者点了才注入 `giscus.app/client.js`**。实测文章页从 29 请求 / 153KB 降到 7 请求 / 26KB——挂载一次评论要拉 19 个 giscus 请求（98KB）+ 1 个 GitHub 头像动图（18KB），不点就一分不花。挂载后通过 MutationObserver 移除按钮，15 秒没出 iframe 则降级为「加载失败，点击重试」。
* **无 React / 无第三方搜索库**：`src/components/SearchBar.astro` 直接以原生 TypeScript 实现全站搜索（标题、描述、标签，支持多关键词与中文单字），彻底移除 `135KB` React runtime 与 Fuse.js 依赖。
* **主题脚本内联**：`toggle-theme.js` 已内联进 `src/layouts/Layout.astro` 的 `<head>`，消除每个页面一次额外请求（原 `public/toggle-theme.js` 已删除）。
* **中文单字搜索优化**：`src/components/SearchBar.astro` 使用归一化后的原生子串匹配，天然支持中文单字（如“学”、“天”）与空格分隔的多关键词搜索。

---

## 五、 文章与静态资源编写指南

### 1. 文章存放与格式
* **文件路径**：`src/content/blog/你的文章标题.md`
* **标准 Frontmatter 头信息**：
  ```markdown
  ---
  author: 异想天开的出题者
  pubDatetime: 2026-10-16T20:00:00.000Z
  title: 文章标题
  featured: false
  draft: false
  tags:
    - 随笔
    - 学习笔记
  description: 这是一篇关于...的简要概述。
  ---

  这里是正文 Markdown 内容...
  ```

### 2. 图片使用策略（推荐直接放本地）
* **存放位置**：直接存放在项目内：
  * 公共直连图：放在 `public/images/xxx.png`，正文引用 `![说明](/images/xxx.png)`。
  * 自动压缩图：放在 `src/assets/images/` 中，通过 Astro `<Image />` 组件调用（会自动无损编译为极小体积的 WebP）。
* **优势**：
  * 免除第三方图床跑路或防盗链风险。
  * 享受同域名 HTTP/3 连接复用（免除了跨域图床 100~200ms 的额外 DNS + TLS 握手）。
  * **缓存差异**：`src/assets/` 里的图会生成带内容哈希的文件名，命中 `/_astro/*` 的 1 年 immutable；`public/` 下的文件保持原名，`public/assets/` 与 `public/images/` 均已配置 1 天缓存（`max-age=86400`）。想要长期强缓存，优先把图放到 `src/assets/` 走哈希。

### 3. 代码块与提示框（Shiki + rehype-callouts）
代码块由 Shiki 渲染，`astro.config.ts` 已启用以下扩展（转换器位于 `src/utils/transformers/`）：

* **文件名徽标**：支持 `file="demo.js"`，同时兼容旧文章的 `title="Demo.cs"`。
  ````markdown
  ```js file="demo.js"
  const answer = 42;
  ```
  ````
* **高亮指定行**：`{1,5-6}` 或带空格的 `{1, 5-6}`。
  ````markdown
  ```text {1, 5-6}
  第1行
  第5行
  第6行
  ```
  ````
* **diff 增删行**：用 `ins={2-3}` / `del={8}`，或代码注释 `// [!code ++]` / `// [!code --]`。
  ````markdown
  ```text ins={2-3} del={8}
  第1行
  第2行
  ```
  ````
* **关键词高亮**：`/关键词/` 或 `// [!code word:关键词]`。
* **提示框（Callouts）**：使用 Obsidian 语法，支持 `note`、`tip`、`info`、`important`、`success`、`question`、`warning`、`danger`、`bug`、`example`、`quote` 等类型；类型后可加 `-` 默认折叠、`+` 默认展开。
  ```markdown
  > [!note] 提示标题
  > 这是提示内容，支持 **Markdown**。

  > [!WARNING]- 可折叠警告
  > 点开后才能看到的内容。
  ```

> 旧文中的 expressive-code 语法（如 `collapse=`、`startLineNumber=`）不是标准 Shiki 语义，目前不会生效；需要折叠内容请改用 callout 折叠语法。

---

## 六、 部署发布与日常运维流程

### 日常三条命令

脚本放在 `scripts/`，纯 Node 原生实现（不新增依赖），Windows 与 Arch 都能跑：

| 场景 | 命令 | 说明 |
| :--- | :--- | :--- |
| 写新文章 | `pnpm new "标题"` | 生成 `src/content/blog/标题.md`，frontmatter 已按 schema 填好；可加 `--tags 随笔,学习笔记`、`--desc "一句话简介"`、`--slug my-post`、`--featured`、`--draft` |
| 发布 | `pnpm ship` | `git add -A` → commit（只改文章时自动写 `post: 更新文章 <时间>`）→ 与远端对齐 → push；若本机有 CF Token 则自动等待 25s 后清边缘缓存（可用 `--no-flush` 跳过）。`--check` 先本地打包；`--dry-run` 只汇报不落地 |
| 清缓存 | `pnpm flush` | 清 Cloudflare 边缘缓存（支持 `--wait <秒>` / `--dry-run`，令牌读 `CLOUDFLARE_API_TOKEN` 或 `~/.cloudflare/api-token`）。边缘 TTL 已拉长至 7~30 天，发布新文章或改老文章后均需清缓存 |

* **分叉保护**：`pnpm ship` 发现本地与 `origin/main` 分叉会直接停下，让你先 `git pull --rebase`，绝不自动 merge 或 force push。
* **别用 `pnpm purge`**：那是 pnpm 内置命令（`clean` 的别名，会删 `node_modules`），和清缓存无关，清缓存用 `pnpm flush`。
* **手工等价流程**（脚本不可用时）：
  ```bash
  git add . && git commit -m "feat: 发布新文章-xxx" && git push origin main
  ```

* **自动发布**：GitHub 收到推送后，Cloudflare Pages 会在 15~30 秒内自动拉取代码并完成构建上线。
* **推送即校验**：`.github/workflows/ci.yml` 在 **push 到 main** 和 PR 时都会跑 `lint` / `format:check` / `check` / `build`（Node 读 `.node-version`，pnpm 12 + `--frozen-lockfile`）。
  * **pnpm 版本必须 ≥10**：`pnpm-workspace.yaml` 里只有 `allowBuilds` 没有 `packages`，pnpm 9 会直接报 `ERROR packages field missing or empty`，整个 job 挂掉。
  * **`src/content/blog/` 不参与 Prettier**：格式化器会重排中文长句，并把代码块里的示例压缩（实测把 `function demo() {` 加空行的写法压成 `function demo() {}`）——那是改内容不是改风格，已在 `.prettierignore` 中排除，正文保持手写原样。
  * **Windows 本地 `pnpm format:check` 会全量报错**：本机 `core.autocrlf=true` 让工作区是 CRLF，而 Prettier 配置要求 LF。这只是本地现象，Linux runner 上是干净的，不要为了"让本地不红"去改仓库。
* **全球缓存即时刷新**：
  * 由于 `s-maxage` 已拉长到 7 天（列表/独立页/RSS）与 30 天（文章页），发布新文章或修改内容上线后**需要清一次 Cloudflare 边缘缓存**：
    * 本地用 `pnpm ship` 且存在 `~/.cloudflare/api-token`（或环境变量）时，推送后会自动等待 25s 并调用 `flush-cache.mjs` 清缓存（`--no-flush` 可跳过）。
    * 在 GitHub 仓库 `Settings → Secrets and variables → Actions` 配置 `CLOUDFLARE_API_TOKEN` 后，`.github/workflows/ci.yml` 的 `purge-cache` 任务也会在 `push` 到 `main` 构建完成后等待 15s 自动清缓存。
    * 访客浏览器缓存窗口（文章 1 小时 / 列表 5 分钟）内已访问过的老访客仍可能看到本地旧缓存，属正常预期。
  * 实测 Cloudflare 边缘的 `stale-while-revalidate` 对 HTML 不生效，因此通过长 `s-maxage` + 发布自动清缓存彻底避免低流量站点频繁回源（回源 TTFB 约 1~2s）。
  * 浏览器 TTL 的取值逻辑见第四节第 1 条：拉长是为了让回访者跳过大陆 ~840ms 的跨境握手。

---

## 七、 核心代码文件导航

| 文件路径 | 核心用途 |
| :--- | :--- |
| `src/config.ts` | 站点基本信息、作者名、Slogan、社交媒体链接与 Giscus 配置 |
| `astro.config.ts` | Astro 框架配置、Prefetch 分级策略（`prefetchAll: false`）、Markdown/LaTeX/Callout 插件、Shiki transformers |
| `src/utils/transformers/` | 自定义 Shiki transformer：文件名徽标、兼容带空格的行高亮语法 |
| `PERF-RESEARCH.md` | 性能调研报告：方案矩阵、A/B 数据、真实用户 RUM 数据与决策依据 |
| `public/_headers` | 全部响应头：缓存策略（哈希资源 1 年 immutable、非哈希 `/assets/*` 1 天、HTML 按类型分 TTL）+ 安全头（HSTS / CSP / X-Frame-Options / Permissions-Policy） |
| `src/styles/base.css` | Tailwind CSS v4 入口、主题颜色 token、原生跨平台系统字体栈与全局基础样式 |
| `src/styles/prose.css` | 文章/关于页按需加载的 `.prose` 排版样式（Tailwind Typography），首页与列表页不下载 |
| `src/content.config.ts` | Content Layer 集合定义与 frontmatter schema（`glob()` loader） |
| `src/layouts/Layout.astro` | 全站根 HTML 骨架、SEO 结构化数据、内联主题切换脚本 |
| `src/layouts/PostDetails.astro` | 文章详情页模版、上一篇/下一篇导航、回到顶部、KaTeX/Callout/排版样式按需引入 |
| `src/components/Comments.astro` | giscus 评论区（原生脚本 + 点击加载 + 主题同步，无 React；不点不拉第三方资源） |
| `src/components/SearchBar.astro` | 原生 TS 多关键词搜索核心组件（无 React runtime、无第三方搜索库） |
| `src/pages/index.astro` | 博客主页布局（精选推荐、最新发布、关于作者） |
| `.github/workflows/ci.yml` | 推送与 PR 触发：lint、format:check、check、build（及 main push 后按需清缓存） |
| `.prettierignore` | 白名单式忽略：只检查代码与配置，`src/content/blog/` 正文豁免 |
| `pnpm-workspace.yaml` | pnpm 10+ 的构建脚本白名单（`allowBuilds`: esbuild / sharp / workerd）；注意它**没有** `packages` 字段，低版本 pnpm 会因此报错 |
| `scripts/*.mjs` | 三条日常命令的实现：`new-post`（生成文章骨架）/ `publish`（`pnpm ship`）/ `flush-cache`（`pnpm flush`） |

---

## 八、 2026-10-26 优化记录与已知限制

### 1. 本次落地

| 项 | 变更 |
| :--- | :--- |
| HSTS | 由 `public/_headers` 全站下发；边缘的 HSTS 开关**保持关闭**，避免两个来源同时发头导致重复而被浏览器忽略 |
| www 301 | 改用账户级 **Bulk Redirects**（Zone 的 Redirect Rules 对 Pages 自定义域不生效，`_redirects` 不支持域名级） |
| `/assets/*` | 去掉误用的 `immutable`，降为 1 天（这些文件名没有内容哈希） |
| 安全头 | 新增 CSP（`frame-ancestors` / `object-src` / `base-uri`）、`X-Frame-Options`、`Permissions-Policy` |
| KaTeX | 改为 `katex.min.css?url` + 条件 `<link>`，无公式的文章页省掉 28.8KB CSS |
| 搜索页 | `client:load` → `client:idle`，React runtime 延后到空闲时加载 |
| OG 图 | 增加 `s-maxage=31536000` |
| 依赖 | 删除 `package-lock.json`，只保留 `pnpm-lock.yaml` |
| CI | Node 18 → `.node-version`；npm → pnpm 12；新增 push 触发；`.prettierignore` 排除正文 |

### 2. 已知限制（有意识保留，不是遗漏）

* **分页缓存与路由隔离**：`SITE.postPerPage` 为 `6`，文章列表第 2 页起路由已拆至 `/posts/page/[page]/`（第 1 页仍为 `/posts/`），并在 `_headers` 中配置 `/posts/page/*`，不再与 `/posts/:slug/` 发生单段路径重叠。
* **KaTeX 字体三份格式**：`dist/_astro` 里同时有 woff2 / woff / ttf，浏览器只会下 woff2，不影响访客，只是部署体积。
* **导航栏不再自动预取**：`prefetchAll: false` 之后，只有挂了 `data-astro-prefetch` 的元素会预取。导航栏 5 个链接走 `hover`（桌面悬停才拉），手机端点击前不会预取——这是换取"少发 6–8 个预取请求"的代价；文章卡片和上下篇仍是 `viewport`，手机端的秒开感保留。
* **Bulk Redirects 不在仓库里**：它是账户级配置。Zone 级设置（`_headers`）随仓库走，账户级设置（Bulk Redirects、Pages 构建配置）需要重建时手动重配。
* **Cloudflare API Token 与本地工具**：令牌在 `C:\Users\Administrator\.cloudflare\api-token`（ACL 收紧到本机用户），配套 `cf.ps1` 直接调 API，令牌从文件读取、不进命令行。例：清缓存
  ```powershell
  cd C:\Users\Administrator\.cloudflare
  .\cf.ps1 -Method POST -Path "/zones/32d9990ec4fe01e99cd72dd6ec276cdc/purge_cache" -Body '{"purge_everything":true}'
  ```
  不再需要时请到面板 Revoke，并删除该文件。
* **CSP 只做了"不碰脚本"的部分**：`script-src` 未设白名单，因为页面有内联主题脚本和 Astro 注入脚本，硬上需要每次构建重算 hash。当前配置已能防点击劫持、插件注入和 `<base>` 劫持。

---

## 九、 2026-10-27 性能优化记录（P0 轮）

完整调研与方案矩阵见 [`PERF-RESEARCH.md`](./PERF-RESEARCH.md)。

### 1. 已落地

| 项 | 变更 | 位置 |
| :--- | :--- | :--- |
| 预取分级 | `prefetchAll: false` + `hover` 默认；卡片/上下篇 `viewport`，导航栏 `hover` | `astro.config.ts`、`Card.tsx`、`PostDetails.astro`、`Header.astro`、`LinkButton.astro`（新增 `prefetch` 属性） |
| Smart Tiered Cache | 边缘未命中时先取上级层，不再跨洋回源（免费计划可用） | Cloudflare 面板/API |
| 邮箱混淆 | 关闭，页面不再注入 `email-decode.min.js` | Cloudflare Scrape Shield |
| 评论区点击加载 | giscus 不再随视口自动加载，改为按钮触发；文章页 29 请求/153KB → **8 请求/27KB**（线上实测） | `src/components/Comments.astro` |
| Always Use HTTPS | 开启，避免访客敲裸域名时先吃一次 `http → https` 的 301 往返 | Cloudflare 面板/API |
| HTML 浏览器 TTL | 文章页 `60→3600`、列表页 `60→300`：回访者在窗口期内**零请求**，省掉一次 ~840ms 的跨境握手 | `public/_headers` |

### 2. 验证数据（本机 preview + Lighthouse 移动端模拟，基线 vs 上线版）

| 页面 | 指标 | 基线 | 上线版 |
| :--- | :--- | :--- | :--- |
| 首页 | FCP / LCP | 1,055ms / 1,206ms | 1,054ms / 1,204ms |
| 首页 | 请求数 / 传输量 | 10 / 45.2KB | 9 / 44.2KB |
| 公式页 | FCP / LCP | 1,656ms / 1,656ms | 1,654ms / 1,654ms |
| 公式页 | 请求数 / 传输量 | 13 / 112.3KB | 12 / 106.6KB |

结论：页面层确实已到天花板（Perf 100/99 打满），本轮收益主要是**少一次预取请求、少 5.7KB 传输、冷启动更快、回访少一次往返**，实验室指标基本持平。

评论区改造后单独复测（**线上**，Lighthouse 移动端）：文章页 **29 请求 / 153.1KB → 8 请求 / 27.0KB**（−83%），Perf 仍 100，LCP 1,144ms（同区间）。详见 `PERF-RESEARCH.md` 8.6。

### 3. 试过但回退/未做（有数据）

* **内联全站 CSS（`build.inlineStylesheets: "always"`）**：做了两轮 A/B。
  * 150ms RTT：FCP 提前 76ms，但 LCP **反而晚 70ms**、传输量 +12KB。
  * 300ms RTT（贴近大陆实测）：首页 LCP 2,258 → **2,103ms**（赢 155ms），公式页 2,706 → **3,004ms**（输 298ms）。
  * 两次都是"省一个 RTT、但把文档撑大"相互抵消 → 回退，保留 1 年 immutable 的外链 CSS。
* **Speculation Rules 预渲染（`experimental.clientPrerender`）**：Astro 4 的 list 规则是 `immediate` eagerness，首页会一次性预渲染多篇文章，占用内存与 CPU。评论区改成点击加载后，原先"预渲染提前拉起 giscus"的风险已消除，但收益（省一次 DOM 解析）依然很薄 → 暂不开，后续可单独 A/B。
* **Web Analytics 信标（未关）**：`beacon.min.js`（10.2KB）由 Zone 级的 RUM 注入规则下发，API token 改不动规则（`is_paused`），只读 `curl` 也看不到——它是按浏览器导航注入的，必须用真实浏览器（如 Lighthouse）才能观察到。实测它 `type="module"` 延后执行、不阻塞渲染，Lighthouse 仍是 100 分。要关的话在面板 **Web Analytics → 对应站点 → 删除/暂停注入**，代价是失去目前唯一的真实用户数据源（第十节的数据就来自它）。

---

## 十、 真实用户数据（Cloudflare RUM，2026-10-13 ~ 10-27）

数据源：Cloudflare Web Analytics 的 GraphQL 数据集（`rumWebVitalsEventsAdaptiveGroups` / `rumPerformanceEventsAdaptiveGroups`），按国家聚合的 p75。

### 1. 核心指标

| 国家 | 样本 | TTFB p75 | FCP p75 | LCP p75 |
| :--- | ---: | ---: | ---: | ---: |
| 中国大陆 | 20 | **930 ms** | 1,512 ms | **1,516 ms** |
| 日本 | 20 | 861 ms | 1,408 ms | 1,408 ms |

### 2. TTFB 拆解（7 天）

| 国家 | DNS p75 | TCP 建连 p75 | TLS 握手 p75 |
| :--- | ---: | ---: | ---: |
| 中国大陆 | 26 ms | **502 ms** | **342 ms** |
| 日本 | 0 ms | 183 ms | 291 ms |
| 美国 | 10 ms | 18 ms | 17 ms |

### 3. 结论（重要）

* 大陆访客的 930ms TTFB 里，**DNS 只占 26ms，TCP+TLS 占 844ms**，服务端响应几乎不花时间。
* 也就是说：**任何页面级优化（内联、减字节、预取）都动不了这 844ms**，它由 CF 免费版从大陆到边缘节点的路由决定。
* 好消息是 **LCP p75 = 1.5s，已经达到 Core Web Vitals「良好」标准（< 2.5s）**，不需要为此花钱。
* 能免费改善的只有两处，都已在第九节落地：**让回访者少连一次**（HTML TTL 拉长、去掉多余第三方域名）、**让首次访问少跳一次**（Always Use HTTPS）。
* **"Cloudflare 优选 IP" 对本项目不适用**：它要求把域名 NS 迁出 Cloudflare（改用 DNSPod 等做分线路解析），而 Pages 自定义域依赖 zone 托管在 Cloudflare；且 `.me` 不能备案，国内节点 CDN 这条路也走不通。网上教程基本都是给 Vercel/Netlify 的，别照抄。
* **要不要买 VPS**：当前没有预算也完全可行——LCP 1.5s 已达标。若将来有 30~100 元/月的余力，唯一能根治那 844ms 的是"境外优化线路 VPS（CN2 GIA / CMIN2）+ GeoDNS 双线分流"，见 `PERF-RESEARCH.md` 第四章 A2/A5。

> 查询方式（令牌在 `C:\Users\Administrator\.cloudflare\api-token`）：
> ```powershell
> # GraphQL，按国家取 p75
> $q = 'query { viewer { accounts(filter: {accountTag: "..."}) {
>   rumWebVitalsEventsAdaptiveGroups(limit: 30, filter: {siteTag: "...", datetime_geq: "...", datetime_leq: "..."}) {
>     count dimensions { countryName } quantiles { timeToFirstByteP75 largestContentfulPaintP75 }
>   } } } }'
> ```
> 数据集：`rumWebVitalsEventsAdaptiveGroups`（LCP/FCP/TTFB/INP/CLS）、`rumPerformanceEventsAdaptiveGroups`（DNS/TCP/TLS 分段）。

---

## 十一、 2026-12-19 架构升级（日本 Azure 东京直连 + 前端 5 项精细化修复）

### 1. 托管架构升级（Cloudflare 灰云 → 日本 Azure 东京独立 IP）
* **动机**：实测中国大陆（北京华为云直连）访问 Cloudflare 免费版常绕行 `AMS` / `LAX`（去 DNS 后 TTFB `1,394–1,768 ms`），而直连日本 Azure 东京（`japaneast`，Microsoft Global Network）TCP 握手稳定在 **`120–124 ms`**、HTTP TTFB **`244 ms`**（提速 5 倍以上），且彻底消灭低流量节点的边缘冷回源 `MISS`。
* **隔离部署**：在 `vm-tokyo-proxy`（`Azure for Students`，每月含 100 GB 免费出站流量）的 `nic-tokyo-proxy` 上新增辅助公网 IP **`20.46.176.27`**（`pip-tokyo-blog`，私网 `10.10.1.5/32`，保留 `10.10.1.4` 为主出站 IP）：
  * `10.10.1.4:443`（`20.46.124.41`）：`sing-box` 独占，与博客完全物理隔离；
  * `10.10.1.5:80/443 (TCP+UDP)`（`20.46.176.27`）：**Caddy v2.11.9** 独占（配置文件见 [`deploy/Caddyfile`](./deploy/Caddyfile)），开启 HTTP/3、自动 HTTPS、Brotli-11 静态预压缩直发（`precompressed zstd br gzip`）、完整安全头/缓存头、`www → apex` 301 与自动导入的 `Link` 预加载头。
* **发布与热备**：
  * 本地：`pnpm deploy:tokyo`（已集成进 `pnpm ship`）自动构建并同步 `dist/` 到 `/srv/blog` 且平滑 reload Caddy；
  * CI：[`.github/workflows/ci.yml`](./.github/workflows/ci.yml) 新增 `deploy-tokyo` 任务（配置 `AZURE_TOKYO_SSH_KEY` Secret 后推送 `main` 即自动同步）；
  * 热备：保留 Cloudflare Pages 自动构建；若东京机异常，在 Cloudflare DNS 切回小黄云指向 `2060490154-github-io.pages.dev` 即可 1 分钟无损回滚。
* **大陆可用性探针**：在北京华为云（`1.92.92.183`）部署 `/usr/local/bin/blog-health-probe.sh`（每 10 分钟记录直连 DNS/TCP/TLS/TTFB 到 `/var/log/blog-probe.log`）。

### 2. 前端与构建层 5 项精细化修复
| 项 | 变更 | 效果 |
| :--- | :--- | :--- |
| 内联超小首屏资产 | [Header.astro](./src/components/Header.astro) 内联精简 `logo.svg` 与汉堡菜单 `<script is:inline>` | 全站每页首屏 **−2 个 HTTP 请求**（消除 `235 B` / `522 B` 响应头大于正文的请求与 1 天缓存 304） |
| Early Hints / Preload 自动生效 | [astro.config.ts](./astro.config.ts) 新增 `earlyHintsIntegration()` | 自动扫描带 hash 的主 CSS 写入 `dist/_headers` 与 `dist/_caddy_early_hints.conf`，同时生成 **Brotli-11** 预压缩 `.br` 伴生文件 |
| 精准清缓存 + 预热 | [scripts/flush-cache.mjs](./scripts/flush-cache.mjs) 默认按 URL 精准清除（支持 `--all` / `--warm-only`） | 保留 `/_astro/*` 不可变缓存不被误清，并在发布后并发预热关键页面 |
| Speculation Rules 去重 | [Layout.astro](./src/layouts/Layout.astro) `prefetch` 降级为 `conservative` | 消除与同条件 `prerender (moderate)` 的冗余调度 |
| 工程与渲染细节 | `Card`/`Datetime` 改为纯 `.astro` 组件并移除 `@astrojs/react`；`about.md` 补齐 `width`/`height`/`loading="lazy"`；文章阅读进度条改为 `transform: scaleX()` + `requestAnimationFrame` | 消除 `dist/_astro/client.*.js` 140 KB 死产物、消除滚动回流与图片 CLS |

---

## 十二、 2026-12-22 升级后收尾

| 项 | 变更 | 效果 |
| :--- | :--- | :--- |
| 排版与 Callout 样式按需加载 | `.prose` 规则拆至 `src/styles/prose.css`，仅文章页/关于页引入；`rehype-callouts` 主题 CSS 通过 `?url` 仅在正文含 `> [!type]` 时插入；`earlyHintsIntegration` 改为只预加载首页实际引用的全局 CSS | 全站首屏阻塞 CSS 8.3 KB → **5.8 KB Brotli**（升级前线上 6.3 KB）；文章/关于页额外按需加载约 0.9 KB 样式；当前无 Callout 文章时 5 KB Callout 主题不再随任意页面下载 |
| OG 图路由与缓存 | OG 端点改为 `src/pages/posts/[slug].png.ts`，恢复扁平 `/posts/<slug>.png`，与 `PostDetails.astro` 生成地址及 `_headers`/`Caddyfile` 的 `/posts/*.png` 规则一致 | 修复 Astro 7 下 OG 图全部 404 的回归；OG 图恢复 1 天浏览器缓存（Cloudflare 边缘 1 年） |
| 错误响应缓存 | Caddy `handle_errors` 的 404 响应加 `Cache-Control: no-store` | 不存在的文章地址不再继承文章页 1 小时缓存 |
| 减少无谓 DNS | 移除文章页常驻的 `<link rel="dns-prefetch" href="https://giscus.app">` | 未点评论时不提前解析第三方域名，点击加载评论仍正常 |
| 搜索页去 Fuse.js | `src/components/SearchBar.astro` 改为原生 TypeScript 归一化子串/多关键词匹配，移除 `fuse.js` 依赖 | 搜索页移除 29.4 KB JS（9.15 KB Brotli），HTML 内联脚本增加约 0.7 KB Brotli，净省约 **8.4 KB Brotli** |
| HTTP/3 全链路确认 | Azure NSG `Allow-Blog-HTTP3` 放行 UDP 443 到 `10.10.1.5`；UFW `443/udp` 放行；Caddy 监听 `10.10.1.5:443/udp`；从北京华为云以 QUIC + ALPN `h3` 实测握手 | 3/3 成功，握手约 **131–141ms**；HTTP/3 可用（此前本地测试环境 UDP 不通属误判） |

### 部署与排障提醒

* **CI 的 `deploy-tokyo` 跳过不会报错**：`.github/workflows/ci.yml` 在 `AZURE_TOKYO_SSH_KEY` 未配置（或目标主机 Secret 不对）时会打印跳过并 `exit 0`，任务仍显示 success。推送后建议用 `curl -I https://ljx520.me/` 看 `last-modified` / `link` 中的 CSS 文件名，或直接执行 `pnpm deploy:tokyo --no-build` 兜底。
* **HTTP/3 排障顺序**：`ss -lntup | grep :443` 看 Caddy UDP 监听 → `sudo nft list chain ip filter ufw-user-input | grep 'udp dport 443'` 看 UFW 计数 → Azure NSG 看 `Allow-Blog-HTTP3`（UDP 443 → `10.10.1.5`）→ 从国内节点用支持 HTTP/3 的 curl 或 QUIC 客户端验证。
* **当前已达成**：页面层可免费优化的项目（CSS 拆分、评论/公式/Callout 按需加载、搜索去 Fuse、OG 路由修复、404 no-store、HTTP/3 确认）均已落地；剩余仅 `dev.svg` 等低收益项与付费/备案线路方案。
