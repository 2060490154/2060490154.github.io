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
  * **OpenGraph 本地字体与缓存**：`src/assets/fonts/regular.ttf` 与 `bold.ttf` 用于编译期 Satori 西文封面渲染（进程内记忆化复用）；若标题/简介包含中文等非 ASCII 字符，优先读取可选的本地 `cjk-regular.ttf` / `cjk-bold.ttf`，否则合并全站 frontmatter 标题/作者与当前文本的非 ASCII 字符为一个共享字符池，10ms 批次内合并去重后每字重最多拉取一次 `Noto Sans SC` 子集（8s 超时）。下载的子集按池哈希缓存到 `node_modules/.cache/blog-og-fonts/`（不入 git），热缓存构建**零字体网络请求、可离线重建**；网络失败且池有扩容时自动降级到最近一次成功的磁盘缓存字体。

### 常用本地命令
```bash
pnpm install       # 安装依赖（唯一锁文件 pnpm-lock.yaml）
pnpm dev           # 本地启动开发服务器 (http://localhost:4321)
pnpm build         # 类型检查 + 生产打包 (astro check && astro build，输出至 dist/)
pnpm preview       # 本地预览打包产物
pnpm new "标题"     # 生成文章骨架（见第五节第 1 条）
pnpm ship          # 提交 + 推送，同步 Azure 东京节点并触发 Pages 热备构建
pnpm deploy:tokyo  # 仅构建并同步 dist/ 到 Azure 东京（--no-build 跳过构建）
pnpm flush         # 清 Cloudflare Pages 热备边缘缓存（主站无需）
pnpm lint          # ESLint
pnpm format:check  # Prettier 校验（Windows 上会因 CRLF 误报，见第六节）
pnpm check         # 单独运行 TypeScript & Astro 模板诊断（pnpm build 也会自动执行）
```

---

## 三、 域名、DNS 与网络接入架构

```
[访客浏览器]
      │ HTTP/3 (QUIC) / HTTP/2 + TLS 1.3
      ▼
[日本 Azure 东京 20.46.176.27（私网 10.10.1.5）]
      │ Caddy v2.11.9 直出 /srv/blog（Brotli-11 预压缩）
      ▼ 东京节点异常时，Cloudflare DNS 切回 Pages 热备
[Cloudflare Pages（自动构建热备）]
```

1. **域名注册**：Namecheap（通过 GitHub Student Developer Pack 领取的免费 `.me` 域名，有效期至 2027 年）。
2. **DNS**：权威 Nameservers 托管在 Cloudflare：
   * `chuck.ns.cloudflare.com`
   * `collins.ns.cloudflare.com`
   * `ljx520.me` 与 `www.ljx520.me` 当前解析到东京节点 `20.46.176.27`。
3. **Cloudflare Zone 信息**：
   * 域名：`ljx520.me`
   * Zone ID：`32d9990ec4fe01e99cd72dd6ec276cdc`
   * 状态：`active`（仅用于 DNS 与 Pages 热备）
4. **SSL / TLS 证书**：东京节点由 Caddy 自动申请并续期 Let's Encrypt 证书，支持 TLS 1.3；`http → https` 由 Caddy 自动 308 跳转；HSTS 由 Caddy 与 `public/_headers` 下发 `max-age=15552000`（暂未启用 `includeSubDomains` 与 `preload`）。
5. **www 301**：东京 Caddy 的 `www.ljx520.me` 站点块将 `https://www.ljx520.me{uri}` 301 到 `https://ljx520.me{uri}`，保留路径与查询串。
6. **热备切换**：东京节点异常时，在 Cloudflare DNS 将域名切回 Cloudflare Pages 即可回滚；Pages 项目地址为 `2060490154-github-io.pages.dev`。

---

## 四、 核心性能与缓存策略（已落地实操）

主站由日本 Azure 东京 Caddy 静态直出，没有共享边缘缓存；浏览器缓存与 Caddy 响应头直接生效。Cloudflare Pages 仅作热备，保留 `public/_headers` 中的边缘缓存规则。

### 1. Caddy 缓存与响应头（主站，`deploy/Caddyfile`）
* **哈希构建产物**：`/_astro/*` → `public, max-age=31536000, immutable`
* **原样静态图 / OG 图**：`/assets/*`、`/images/*`、`/favicon.svg`、`/apple-touch-icon.png`、`/astropaper-og.jpg`、`/og.png`、`/posts/*.png` → `public, max-age=86400`
* **首页 / 列表 / 标签 / 归档**：`public, max-age=300, stale-while-revalidate=86400`
* **文章页**：`public, max-age=3600, stale-while-revalidate=604800`
* **关于 / 搜索**：`public, max-age=3600, stale-while-revalidate=86400`
* **RSS**：`max-age=600`；`robots.txt` / `sitemap*`：`max-age=60`
* **错误响应**：`handle_errors` 对所有错误响应复用安全头并设置 `Cache-Control: no-store`；404 返回定制 `404.html`（HTTP 状态仍为 404，`Link` 预加载头仅 2xx 输出）；`/_headers`、`/_caddy_early_hints.conf`、`/404.html` 直链用 `error` 走统一 404
* **安全头**：HSTS、CSP（`frame-ancestors` / `object-src` / `base-uri`）、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff`、`Referrer-Policy`、`Permissions-Policy`；主站、`www` 301 与 IP 站点块均移除 `Server`
* **预加载**：构建期只把首页实际引用的全局 CSS 写入 `dist/_caddy_early_hints.conf` 的 `Link: <...>; rel=preload; as=style`（仅 2xx 最终响应头，非 103）；页面专属 CSS 不预加载
* **传输**：HTTP/3（UDP 443，北京华为云实测 QUIC 握手约 131–141ms）、TLS 1.3、预压缩 Brotli-11 `.br` 直出（回退 `encode zstd gzip`）

### 2. 构建期预压缩与按需样式
* `earlyHintsIntegration` 在构建结束后把 `.html/.css/.js/.mjs/.svg/.xml/.txt/.json` 文本资源（>512 B）压成 `.br` 伴生文件，Caddy 直接发送，避免运行时压缩 CPU。
* 全局主 CSS 约 5.8KB Brotli，仅首页实际引用的全局样式进入 Early Hints。
* `src/styles/prose.css`（约 0.9KB Brotli）只在文章页与关于页加载。
* `rehype-callouts` 主题（约 0.8KB Brotli）只在正文含 `> [!type]` 时加载。
* KaTeX CSS 与字体只在正文含 `$...$` / `$$...$$` 时加载；无公式文章不下载。
* Cloudflare Pages 热备仍由 `public/_headers` 控制边缘缓存（列表/独立页/RSS `s-maxage=604800`、文章页 `s-maxage=2592000`、OG 图 `s-maxage=31536000`）；主站东京不使用 `s-maxage`，需要刷新热备缓存时用 `pnpm flush`。

### 3. 前端交互与加载提速
* **Speculation Rules 悬停预渲染 + 原生 CSS 视图过渡**：在 `Layout.astro` 注入 `eagerness: "moderate"` 的 `<script type="speculationrules">`，配合原生 CSS `@view-transition { navigation: auto; }`，不引入客户端路由 JS；不支持 Speculation Rules 的浏览器由 Astro Prefetch（卡片 `viewport`、导航 `hover`）兜底。
* **KaTeX 样式按需加载**：`PostDetails.astro` 用 `import katexCssHref from "katex/dist/katex.min.css?url"`，按正文内容条件插入 `<link>`。
* **Callout 样式按需加载**：`rehype-callouts/theme/obsidian?url` 仅在检测到 `> [!type]` 时插入。
* **排版样式按需加载**：`.prose` 规则位于 `src/styles/prose.css`，仅文章页/关于页引入。
* **评论区点击加载**：`src/components/Comments.astro` 默认只渲染按钮，读者点击后才注入 giscus 脚本；不点评论不发起第三方请求，也不再常驻 `dns-prefetch`。
* **原生搜索**：`src/components/SearchBar.astro` 使用原生 TypeScript 归一化子串/多关键词匹配，无 React、无 Fuse.js，支持中文单字（如“学”、“天”）。`/search/` 与 404 页面带 `noindex, follow`，且 `/search/` 已从 sitemap 排除（`robots.txt` 不禁抓以便爬虫读取 `noindex`）。
* **主题脚本内联**：主题切换脚本内联在 `Layout.astro` 的 `<head>`，消除额外请求。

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

### 日常命令

脚本放在 `scripts/`，纯 Node 原生实现（不新增依赖），Windows 与 Arch 都能跑：

| 场景 | 命令 | 说明 |
| :--- | :--- | :--- |
| 写新文章 | `pnpm new "标题"` | 生成 `src/content/blog/标题.md`，frontmatter 已按 schema 填好；可加 `--tags 随笔,学习笔记`、`--desc "一句话简介"`、`--slug my-post`、`--featured`、`--draft` |
| 发布 | `pnpm ship` | `git add -A` → commit → 与远端对齐 → push；本机存在东京 SSH key 时自动构建并同步 `dist/` 到东京 `/srv/blog`，有 CF Token 时再清 Pages 热备缓存（`--no-flush` 跳过）。`--check` 先本地打包；`--dry-run` 只汇报不落地。push 成功后若东京同步失败会以非零码退出，提示修复后重跑 `pnpm deploy:tokyo`，不再静默吞错 |
| 仅部署东京 | `pnpm deploy:tokyo` | 通过**单次 SSH 会话**上传 tar 包并解包到独立时间戳临时目录，远端先备份 `/srv/blog` 再执行两阶段 `rsync`（先传 `_astro`，再同步其余文件并保留旧 `_astro` 哈希资源），最后 `sudo -n systemctl reload caddy`；远端中途失败自动用备份回滚，临时目录自动清理。`--no-build` 跳过构建；`--dry-run` 仅本地打包预览，不连接服务器 |
| 清热备缓存 | `pnpm flush` | 清 Cloudflare Pages 热备边缘缓存（支持 `--wait <秒>` / `--dry-run`，令牌读 `CLOUDFLARE_API_TOKEN` 或 `~/.cloudflare/api-token`）；主站东京无共享边缘缓存，正常发版不需要清 |

* **分叉保护**：`pnpm ship` 发现本地与 `origin/main` 分叉会直接停下，让你先 `git pull --rebase`，绝不自动 merge 或 force push。
* **别用 `pnpm purge`**：那是 pnpm 内置命令（`clean` 的别名，会删 `node_modules`），和清缓存无关，清缓存用 `pnpm flush`。
* **手工等价流程**（脚本不可用时）：
  ```bash
  git add . && git commit -m "feat: 发布新文章-xxx" && git push origin main
  pnpm deploy:tokyo --no-build
  ```

* **自动发布与校验**：
  * `.github/workflows/ci.yml` 在 push 到 main 和 PR 时跑 `lint` / `format:check` / `check`（`pnpm run check` 跑一次 `astro check`），随后用 `pnpm exec astro build` 打包（不重复执行 check）；Node 读 `.node-version`，pnpm 由 `pnpm/action-setup` 精确安装 `12.29.0`（与 Dockerfile、本地一致），安装依赖带 `--frozen-lockfile`。
  * `deploy-tokyo` 与 `purge-cache` 任务在对应 Secret 未配置时仍显示 success，但会在步骤 Summary 和运行 Notice 中写明跳过原因（不再是完全无提示的静默跳过）。当前 GitHub 仓库未配置这两个 Actions Secret，实际东京部署与 Pages 清缓存由本地 `pnpm ship` 使用本机 SSH key 与 `~/.cloudflare/api-token` 完成。**不要同时开启 CI 自动部署和本地 `ship` 自动部署**：若以后在 GitHub 配置 `AZURE_TOKYO_SSH_KEY` 让 CI 部署东京，本地发布请加 `--no-deploy` 避免两个 rsync 并发写同一 `/srv/blog`。另外 CI 与本地部署脚本只同步 `dist/`、不重传 `deploy/Caddyfile`；修改 Caddyfile 后需单独上传到服务器 Caddy 配置路径，先 `caddy validate` 再 reload。
  * Cloudflare Pages 热备会自动拉取 GitHub 构建上线，通常 15~30 秒；`purge-cache` 任务在配置 `CLOUDFLARE_API_TOKEN` 后自动清热备缓存。
  * `pnpm-workspace.yaml` 只有 `allowBuilds` 没有 `packages`，pnpm 9 会报错，必须使用 pnpm ≥10。
  * `src/content/blog/` 不参与 Prettier（格式化器会重排中文长句、压扁代码块示例），已在 `.prettierignore` 排除。
  * Windows 本地 `pnpm format:check` 会因 `core.autocrlf=true` 的 CRLF 全量误报；Linux runner 正常，不要为此改仓库行为。
* **缓存更新注意**：主站东京直出，修改文章并 `pnpm deploy:tokyo` 后立即生效；访客浏览器在 TTL 窗口（文章 1 小时 / 列表 5 分钟）内仍可能看到本地旧缓存，属正常预期。只有 Cloudflare Pages 热备被访问时才需要 `pnpm flush` 清边缘缓存。

---

## 七、 核心代码文件导航

| 文件路径 | 核心用途 |
| :--- | :--- |
| `src/config.ts` | 站点基本信息、作者名、Slogan、社交媒体链接与 Giscus 配置 |
| `astro.config.ts` | Astro 框架配置、Prefetch 分级策略（`prefetchAll: false`）、Markdown/LaTeX/Callout 插件、Shiki transformers |
| `src/utils/transformers/` | 自定义 Shiki transformer：文件名徽标、兼容带空格的行高亮语法 |
| `PERF-RESEARCH.md` | 当前性能现状与实测记录（历史 Cloudflare 调研已清理） |
| `public/_headers` | Cloudflare Pages 热备的缓存策略与安全头（主站响应头在 deploy/Caddyfile） |
| `deploy/Caddyfile` | 东京节点 Caddy 配置：静态直出、HTTP/3、缓存头、安全头、www 301、404 与 Early Hints |
| `src/styles/base.css` | Tailwind CSS v4 入口、主题颜色 token、原生跨平台系统字体栈与全局基础样式 |
| `src/styles/prose.css` | 文章/关于页按需加载的 `.prose` 排版样式（Tailwind Typography），首页与列表页不下载 |
| `src/content.config.ts` | Content Layer 集合定义与 frontmatter schema（`glob()` loader） |
| `src/layouts/Layout.astro` | 全站根 HTML 骨架、SEO 结构化数据、内联主题切换脚本 |
| `src/layouts/PostDetails.astro` | 文章详情页模版、上一篇/下一篇导航、回到顶部、KaTeX/Callout/排版样式按需引入 |
| `src/components/Comments.astro` | giscus 评论区（原生脚本 + 点击加载 + 主题同步，无 React；不点不拉第三方资源） |
| `src/components/SearchBar.astro` | 原生 TS 多关键词搜索核心组件（无 React runtime、无第三方搜索库） |
| `src/pages/index.astro` | 博客主页布局（精选推荐、最新发布、关于作者） |
| `.github/workflows/ci.yml` | 推送与 PR 触发：lint、format:check、check、build，以及 main push 后的东京部署与热备清缓存 |
| `.prettierignore` | 白名单式忽略：只检查代码与配置，`src/content/blog/` 正文豁免 |
| `pnpm-workspace.yaml` | pnpm 10+ 的构建脚本白名单（`allowBuilds`: esbuild / sharp / workerd）；注意它**没有** `packages` 字段，低版本 pnpm 会因此报错 |
| `scripts/*.mjs` | 日常命令实现：`new-post`（`pnpm new`）/ `publish`（`pnpm ship`）/ `deploy-tokyo`（`pnpm deploy:tokyo`）/ `flush-cache`（`pnpm flush`） |

---

## 八、 2026-12-19 架构升级（日本 Azure 东京直连 + 前端 5 项精细化修复）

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

## 九、 2026-12-22 升级后收尾

| 项 | 变更 | 效果 |
| :--- | :--- | :--- |
| 排版与 Callout 样式按需加载 | `.prose` 规则拆至 `src/styles/prose.css`，仅文章页/关于页引入；`rehype-callouts` 主题 CSS 通过 `?url` 仅在正文含 `> [!type]` 时插入；`earlyHintsIntegration` 改为只预加载首页实际引用的全局 CSS | 全站首屏阻塞 CSS 8.3 KB → **5.8 KB Brotli**（升级前线上 6.3 KB）；文章/关于页额外按需加载约 0.9 KB 样式；当前无 Callout 文章时 5 KB Callout 主题不再随任意页面下载 |
| OG 图路由与缓存 | OG 端点改为 `src/pages/posts/[slug].png.ts`，恢复扁平 `/posts/<slug>.png`，与 `PostDetails.astro` 生成地址及 `_headers`/`Caddyfile` 的 `/posts/*.png` 规则一致 | 修复 Astro 7 下 OG 图全部 404 的回归；OG 图恢复 1 天浏览器缓存（Cloudflare Pages 热备边缘 1 年） |
| 错误响应缓存 | Caddy `handle_errors` 的 404 响应加 `Cache-Control: no-store` | 不存在的文章地址不再继承文章页 1 小时缓存 |
| 减少无谓 DNS | 移除文章页常驻的 `<link rel="dns-prefetch" href="https://giscus.app">` | 未点评论时不提前解析第三方域名，点击加载评论仍正常 |
| 搜索页去 Fuse.js | `src/components/SearchBar.astro` 改为原生 TypeScript 归一化子串/多关键词匹配，移除 `fuse.js` 依赖 | 搜索页移除 29.4 KB JS（9.15 KB Brotli），HTML 内联脚本增加约 0.7 KB Brotli，净省约 **8.4 KB Brotli** |
| HTTP/3 全链路确认 | Azure NSG `Allow-Blog-HTTP3` 放行 UDP 443 到 `10.10.1.5`；UFW `443/udp` 放行；Caddy 监听 `10.10.1.5:443/udp`；从北京华为云以 QUIC + ALPN `h3` 实测握手 | 3/3 成功，握手约 **131–141ms**；HTTP/3 可用（此前本地测试环境 UDP 不通属误判） |

### 部署与排障提醒

* **服务器 UFW 有 SSH 连接限速**：`22/tcp LIMIT` 规则限制同一来源 IP **30 秒内最多 6 个新 TCP 连接**（超出直接在内核层 `REJECT`，sshd 日志里不会有记录）。新版 `deploy-tokyo` 已把上传、同步和 reload 合并为**单次 SSH 会话**以避开此限制；手动排障或连续跑多次脚本时也不要在 30 秒内连开 6 条以上 `ssh`/`scp`。不要为部署方便直接删除这条防爆破规则。
* **CI 的 `deploy-tokyo` 跳过不会报错**：`.github/workflows/ci.yml` 在 `AZURE_TOKYO_SSH_KEY` 未配置（或目标主机 Secret 不对）时会打印跳过并 `exit 0`，任务仍显示 success。推送后建议用 `curl -I https://ljx520.me/` 看 `last-modified` / `link` 中的 CSS 文件名，或直接执行 `pnpm deploy:tokyo --no-build` 兜底。
* **HTTP/3 排障顺序**：`ss -lntup | grep :443` 看 Caddy UDP 监听 → `sudo nft list chain ip filter ufw-user-input | grep 'udp dport 443'` 看 UFW 计数 → Azure NSG 看 `Allow-Blog-HTTP3`（UDP 443 → `10.10.1.5`）→ 从国内节点用支持 HTTP/3 的 curl 或 QUIC 客户端验证。
* **当前已达成**：页面层可免费优化的项目（CSS 拆分、评论/公式/Callout 按需加载、搜索去 Fuse、OG 路由修复、404 no-store、HTTP/3 确认）均已落地；剩余仅 `dev.svg` 等低收益项与付费/备案线路方案。
