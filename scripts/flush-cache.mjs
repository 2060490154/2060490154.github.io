#!/usr/bin/env node
/**
 * 精准清理 ljx520.me 的 Cloudflare 边缘缓存（并可选预热关键页面）。
 *
 * 默认仅按 URL 精准清除 HTML/Feed/Sitemap，绝不清空带内容哈希的 `/_astro/*`
 * 不可变资源，避免发版后触发整站冷回源；如需全量清缓存可传 `--all`。
 *
 * 令牌来源（按顺序）：环境变量 CLOUDFLARE_API_TOKEN → ~/.cloudflare/api-token
 *   pnpm flush                 # 精准清缓存 + 预热核心页
 *   pnpm flush --all           # 全量清空边缘缓存 + 预热
 *   pnpm flush --warm-only     # 不调 CF API，仅预热关键页面
 *   pnpm flush --no-warm       # 清缓存后不预热
 *   pnpm flush --wait 25
 *   pnpm flush --dry-run
 */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";

const ZONE_ID =
  process.env.CLOUDFLARE_ZONE_ID || "32d9990ec4fe01e99cd72dd6ec276cdc";
const DEFAULT_SITE = (
  process.env.SITE_URL || "https://ljx520.me"
).replace(/\/+$/, "");
const TOKEN_FILE = path.join(os.homedir(), ".cloudflare", "api-token");
const BLOG_DIR = path.resolve(process.cwd(), "src/content/blog");
const MAX_FILES_PER_PURGE = 30;

const CORE_PATHS = [
  "/",
  "/posts/",
  "/tags/",
  "/archives/",
  "/about/",
  "/search/",
  "/rss.xml",
  "/sitemap-index.xml",
  "/sitemap-0.xml",
];

export function resolveTokenSync() {
  if (process.env.CLOUDFLARE_API_TOKEN) {
    return process.env.CLOUDFLARE_API_TOKEN.trim();
  }
  return existsSync(TOKEN_FILE) ? TOKEN_FILE : null;
}

export async function readToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) {
    return process.env.CLOUDFLARE_API_TOKEN.trim();
  }

  if (existsSync(TOKEN_FILE)) {
    const token = (await readFile(TOKEN_FILE, "utf8")).trim();
    if (token) return token;
  }

  throw new Error(
    `找不到 API Token：设置环境变量 CLOUDFLARE_API_TOKEN，或把令牌写入 ${TOKEN_FILE}`
  );
}

async function collectSiteUrls(siteBase = DEFAULT_SITE) {
  const paths = new Set(CORE_PATHS);

  try {
    const entries = await readdir(BLOG_DIR);
    for (const entry of entries) {
      if (!entry.endsWith(".md") && !entry.endsWith(".mdx")) continue;
      const raw = await readFile(path.join(BLOG_DIR, entry), "utf8");
      const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      const fm = fmMatch?.[1] ?? "";
      if (/^draft:\s*true\b/m.test(fm)) continue;

      const slugMatch = fm.match(/^slug:\s*["']?([^"'\r\n]+)["']?/m);
      const slug = slugMatch
        ? slugMatch[1].trim()
        : entry.replace(/\.(md|mdx)$/i, "");
      const encoded = encodeURIComponent(slug);
      paths.add(`/posts/${encoded}/`);
    }
  } catch {
    // Fallback to core paths if src/content/blog is unavailable
  }

  return Array.from(paths).map(route => `${siteBase}${route}`);
}

export async function warmUrls(urls, { dryRun = false } = {}) {
  const targets = urls.slice(0, 12);
  if (dryRun) {
    process.stdout.write(`→ [dry-run] 将预热 ${targets.length} 个关键页面\n`);
    return;
  }

  const results = await Promise.allSettled(
    targets.map(async url => {
      const res = await globalThis.fetch(url, {
        method: "GET",
        headers: {
          "Accept-Encoding": "br, gzip",
          "User-Agent": "blog-cache-warmer/1.0",
        },
        signal: AbortSignal.timeout(10000),
      });
      await res.arrayBuffer();
      return { url, status: res.status };
    })
  );

  const ok = results.filter(
    r => r.status === "fulfilled" && r.value.status < 400
  ).length;
  process.stdout.write(`✓ 预热完成：${ok}/${targets.length} 个页面响应正常\n`);
}

export async function purgeCache({
  dryRun = false,
  waitSeconds = 0,
  purgeAll = false,
  warm = true,
  warmOnly = false,
  siteBase = DEFAULT_SITE,
} = {}) {
  const urls = await collectSiteUrls(siteBase);

  if (warmOnly) {
    await warmUrls(urls, { dryRun });
    return;
  }

  const token = await readToken();

  if (dryRun) {
    const mode = purgeAll
      ? `全量清空 zone ${ZONE_ID}`
      : `按 URL 精准清除 ${urls.length} 个页面（保留 /_astro/*）`;
    process.stdout.write(
      `→ [dry-run] 将${mode}${waitSeconds > 0 ? `（等待 ${waitSeconds}s 后执行）` : ""}\n`
    );
    if (warm) await warmUrls(urls, { dryRun: true });
    return;
  }

  if (waitSeconds > 0) {
    process.stdout.write(
      `→ 等待 ${waitSeconds}s 让部署构建完成…\n`
    );
    await sleep(waitSeconds * 1000);
  }

  const endpoint = `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/purge_cache`;
  const batches = purgeAll
    ? [{ purge_everything: true }]
    : Array.from(
        { length: Math.ceil(urls.length / MAX_FILES_PER_PURGE) },
        (_, idx) => ({
          files: urls.slice(
            idx * MAX_FILES_PER_PURGE,
            (idx + 1) * MAX_FILES_PER_PURGE
          ),
        })
      );

  for (const body of batches) {
    const response = await globalThis.fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok || !payload.success) {
      const detail =
        (payload.errors || [])
          .map(item => `${item.code} ${item.message}`)
          .join("; ") || `HTTP ${response.status}`;
      throw new Error(`清缓存失败：${detail}`);
    }
  }

  process.stdout.write(
    `\n✓ 已${purgeAll ? "全量清空" : `精准清除 ${urls.length} 个 URL 的`}边缘缓存（${new Date().toLocaleString("zh-CN")}）\n` +
      `  已缓存过的访客仍可能在自己浏览器的 TTL 窗口内看到旧版，属正常现象。\n`
  );

  if (warm) {
    await warmUrls(urls);
  }
  process.stdout.write("\n");
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("flush-cache.mjs")
) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const purgeAll = args.includes("--all");
  const warmOnly = args.includes("--warm-only");
  const warm = !args.includes("--no-warm");
  let siteBase = DEFAULT_SITE;
  const siteIndex = args.indexOf("--site");
  if (siteIndex !== -1 && args[siteIndex + 1]) {
    siteBase = args[siteIndex + 1].replace(/\/+$/, "");
  }

  let waitSeconds = 0;
  const waitIndex = args.indexOf("--wait");
  if (waitIndex !== -1) {
    const parsed = Number(args[waitIndex + 1]);
    if (!Number.isFinite(parsed) || parsed < 0) {
      process.stderr.write("\n✗ --wait 需要非负秒数，例如 --wait 25\n\n");
      process.exit(1);
    }
    waitSeconds = parsed;
  }

  try {
    await purgeCache({
      dryRun,
      waitSeconds,
      purgeAll,
      warm,
      warmOnly,
      siteBase,
    });
  } catch (error) {
    process.stderr.write(
      `\n✗ ${error instanceof Error ? error.message : String(error)}\n`
    );
    process.stderr.write(
      "  令牌权限需包含 ljx520.me 的 Cache Purge，可在 Cloudflare 面板重新签发。\n\n"
    );
    process.exit(1);
  }
}
