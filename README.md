# 异想天开的出题者

个人博客：[https://ljx520.me/](https://ljx520.me/)

基于 [AstroPaper](https://github.com/satnaing/astro-paper) 深度定制，使用 Astro 7 静态构建、Tailwind CSS 4，无 React 客户端运行时。

## 特性

- 文章、标签、归档、关于与原生多关键词搜索（支持中文单字）
- 系统字体栈，零外部字体依赖；亮/暗主题
- Shiki 代码高亮（文件名、行高亮、diff、关键词高亮）+ rehype-callouts 提示框 + KaTeX 按需加载
- 评论区点击加载，未点击时不请求第三方资源
- 构建期生成 OG 分享图、RSS 与 Sitemap
- HTTP/3、Brotli-11 预压缩、不可变静态资源缓存

## 技术栈

- Astro v7 + TypeScript + Tailwind CSS v4
- pnpm（唯一锁文件 `pnpm-lock.yaml`）
- Node.js v26（`.node-version` 锁定）
- 部署：日本 Azure 东京 Caddy 主站 + Cloudflare Pages 热备

## 本地开发

```bash
pnpm install
pnpm dev      # http://localhost:4321
pnpm build    # astro check && astro build，输出到 dist/
pnpm preview
```

## 常用命令

| 命令                                             | 说明                                               |
| :----------------------------------------------- | :------------------------------------------------- |
| `pnpm new "标题"`                                | 生成文章骨架                                       |
| `pnpm ship`                                      | 提交、推送并同步东京节点                           |
| `pnpm deploy:tokyo`                              | 构建并同步 `dist/` 到东京（`--no-build` 跳过构建） |
| `pnpm flush`                                     | 清理 Cloudflare Pages 热备边缘缓存                 |
| `pnpm lint` / `pnpm format:check` / `pnpm check` | 代码检查、格式校验、类型检查                       |

## 部署架构

```text
访客 → 日本 Azure 东京（Caddy，HTTP/3/Brotli 直出）
         └─ 异常时 Cloudflare DNS 切回 Cloudflare Pages 热备
```

GitHub Actions 在推送到 `main` 时执行 lint / format:check / check / build，并在配置相应 Secret 后同步东京节点与清理热备缓存。

## 文档

- [`BLOG_CONFIG.md`](./BLOG_CONFIG.md)：架构、缓存、写作、部署与运维指南
- [`PERF-RESEARCH.md`](./PERF-RESEARCH.md)：当前性能现状与实测记录

## 目录结构

```text
src/
├── components/     # 页面组件
├── content/blog/   # 文章 Markdown
├── layouts/        # 布局
├── pages/          # 路由与 OG 图端点
├── styles/         # 全局样式与按需排版样式
└── utils/          # 内容与渲染工具
public/             # 静态资源与 _headers（Pages 热备）
deploy/Caddyfile    # 东京节点 Caddy 配置
scripts/            # 发布、部署、清缓存等脚本
```

## 许可

基于 AstroPaper 定制，Licensed under the MIT License，详见 [LICENSE](./LICENSE)。
