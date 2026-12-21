# 访客加载速度报告

> 更新日期：2026-12-22 ｜ 站点：<https://ljx520.me/> ｜ 当前架构：日本 Azure 东京 Caddy 直连 + Cloudflare Pages 热备
>
> 早期（2026-10-27）基于 Cloudflare 免费版边缘架构的调研内容已过期并移除；如需回看可查 `git log -- PERF-RESEARCH.md`。

---

## 一、结论先行

页面层可免费优化的项目已基本做完，当前瓶颈主要在网络路径与付费线路本身：

* 全站首屏阻塞 CSS 已压到约 **5.8KB Brotli**；文章/关于页额外按需加载约 0.9KB 排版样式。
* 评论区、KaTeX、Callout 主题均按需加载；搜索页已移除 Fuse.js，改为原生多关键词检索。
* 已移除 Astro Prefetch（消除 `page.*.js` 外部脚本与视口并发预取），统一走 Speculation Rules（`prerender: moderate`）+ 非 Chromium 轻量 hover/touch 兜底；文章页进度条改纯 CSS Scroll-Driven Animation，标题锚点与代码复制按钮改构建期生成，消除加载期强制回流。
* 北京华为云到东京节点实测 QUIC（ALPN `h3`）握手 3/3 成功，约 **131–141ms**；HTTP/3 可用。
* 当前没有值得继续投入的页面级大改项；剩余主要是 Cloudflare DNS 补充 `HTTPS (SVCB)` 记录、部署 Secret 检查，以及付费/备案线路方案。

---

## 二、当前架构与网络

* **主站**：`https://ljx520.me/` → `20.46.176.27`（日本 Azure 东京 `vm-tokyo-proxy` 的辅助公网 IP，私网 `10.10.1.5`）→ Caddy v2.11.9 静态直出 `/srv/blog`。
* **热备**：Cloudflare Pages 自动构建，项目地址 `2060490154-github-io.pages.dev`；东京节点异常时可在 Cloudflare DNS 切回。
* **HTTP/3 链路**：
  * Azure NSG `Allow-Blog-HTTP3`：Inbound Allow UDP 443 → `10.10.1.5`，来源 `*`。
  * UFW：`10.10.1.5 443/udp ALLOW IN # blog-http3`，测试期间计数器正常增长。
  * Caddy 监听 `10.10.1.5:443/udp`。
  * 北京华为云以 QUIC + ALPN `h3` 实测握手：141.3ms / 131.1ms / 131.5ms。
* **服务器传输栈**：BBR + fq、TCP Fast Open 已开启；TLS 1.3 与 Session Resumption 正常；Caddy（Go TLS）不支持 0-RTT，暂不为这一点更换 Nginx。
* **线路对比**：2026-12-19 迁移前，Cloudflare 免费版从大陆常绕行 `AMS` / `LAX`，TTFB 约 1,394–1,768ms；直连 Azure 东京 TCP 握手约 120–124ms、HTTP TTFB 约 244ms。

---

## 三、当前页面传输与缓存

| 项目 | 当前结果 |
| :--- | :--- |
| 全站阻塞 CSS | **5,865 B Brotli**（原始 32,555 B）；升级后未拆前 8,303 B，升级前旧版 6,342 B |
| 排版样式 `prose.css` | 4,778 B 原始 / **904 B Brotli**，仅文章页与关于页加载 |
| Callout 主题 | 5,007 B 原始 / **808 B Brotli**，仅正文含 `> [!type]` 时加载（当前无文章加载） |
| KaTeX CSS 与字体 | **6,911 B Brotli**，仅正文含公式的文章加载；构建期改为 `font-display: swap` 并预加载两枚核心 `.woff2` 字体 |
| 前端运行时 JS | 全站 **0 外部 JS 请求**（已移除 2.4KB Astro Prefetch 脚本；`<head>` 防闪屏脚本压至 ~300B；交互逻辑由 Vite 压缩内联模块执行） |
| 文章页交互与渲染 | 阅读进度条优先纯 CSS `animation-timeline: scroll()`；标题 `#` 锚点与代码复制按钮构建期静态生成，单事件委托，消除加载期强制回流 |
| 搜索页 | HTML 21,552 B 原始 / **6,058 B Brotli**；已移除 29,443 B 原始 / **9,148 B Brotli** 的 SearchBar JS，净省约 **8.4KB Brotli** |
| 评论区 | 点击按钮后才注入 giscus 脚本，不点不请求第三方资源；无常驻 `dns-prefetch` |
| OG 图 | 构建期为 `/posts/<slug>.png`，浏览器 `max-age=86400`；不存在的路径返回 404 且 `no-store` |
| HTML 缓存 | 东京 Caddy：列表 300s、文章 3600s、关于/搜索 3600s，均带 `stale-while-revalidate` |
| 哈希资源 | `/_astro/*`：`max-age=31536000, immutable` |
| Early Hints / Preload | 构建期只预加载首页实际引用的全局 CSS，页面专属 CSS 不预加载 |
| 压缩与协议 | Brotli-11 `.br` 预压缩直出（回退 `encode zstd gzip`）、HTTP/3、TLS 1.3 |

Cloudflare Pages 热备仍使用 `public/_headers` 中的 `s-maxage` 边缘缓存策略；主站东京无共享边缘缓存，不依赖 `s-maxage`。

---

## 四、试过但未采用 / 剩余边界

| 事项 | 结论 |
| :--- | :--- |
| 内联全站 CSS（`build.inlineStylesheets: "always"`） | 历史两轮 A/B 净收益为零：FCP 提前但文档变大推迟 LCP，保留外链 immutable CSS |
| Speculation Rules 预渲染 | 已通过 `<script type="speculationrules">` 开启 `prerender: moderate`（悬停/按下触发），并移除 Astro Prefetch 避免重复请求与视口批量预取 |
| 搜索页去 Fuse.js | 已落地；原生归一化子串/多关键词匹配，支持中文单字 |
| `dev.svg` 转 WebP/AVIF | 仅关于页懒加载，Brotli 后 5.5KB，转位图未必更小，保留 |
| Lighthouse CI 回归门槛 | 可选防退化维护项，尚未加入 |
| TLS 0-RTT | Caddy/Go 不支持；换 Nginx 复杂度过高，不做 |
| 更快国内线路 | 优化线路 VPS（CN2 GIA / CMIN2）或备案 + 国内 CDN 属于付费/备案路线，当前 LCP 已达标，暂不做 |
| CI Tokyo 部署 | 配置 `AZURE_TOKYO_SSH_KEY` 后自动同步；未配置时 workflow 会静默跳过，发版后需核对线上 `last-modified` 或执行 `pnpm deploy:tokyo --no-build` |

---

## 五、参考

- [Astro Prefetch / Speculation Rules](https://docs.astro.build/en/guides/prefetch/)
- [Cloudflare Pages Headers](https://developers.cloudflare.com/pages/configuration/headers/)
- [Cloudflare China Network（需 Enterprise + ICP）](https://developers.cloudflare.com/china-network/)
- [Caddyfile 文档](https://caddyserver.com/docs/caddyfile)
