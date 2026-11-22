#!/usr/bin/env node
/**
 * 清空 ljx520.me 的 Cloudflare 边缘缓存。
 *
 * 由于 HTML 边缘缓存（s-maxage）已拉长至 7~30 天，每次发新文章、改老文章
 * 或更新站点配置上线后都需要清空边缘缓存，让所有访客看到最新内容。
 *
 * 令牌来源（按顺序）：环境变量 CLOUDFLARE_API_TOKEN → ~/.cloudflare/api-token
 *   pnpm flush
 *   pnpm flush --wait 25
 *   pnpm flush --dry-run
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";

const ZONE_ID =
  process.env.CLOUDFLARE_ZONE_ID || "32d9990ec4fe01e99cd72dd6ec276cdc";
const TOKEN_FILE = path.join(os.homedir(), ".cloudflare", "api-token");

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

export async function purgeCache({ dryRun = false, waitSeconds = 0 } = {}) {
  const token = await readToken();

  if (dryRun) {
    process.stdout.write(
      `→ [dry-run] 将清空 zone ${ZONE_ID} 的全部边缘缓存${waitSeconds > 0 ? `（等待 ${waitSeconds}s 后执行）` : ""}\n`
    );
    return;
  }

  if (waitSeconds > 0) {
    process.stdout.write(
      `→ 等待 ${waitSeconds}s 让 Cloudflare Pages 完成部署构建…\n`
    );
    await sleep(waitSeconds * 1000);
  }

  const endpoint = `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/purge_cache`;
  const response = await globalThis.fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ purge_everything: true }),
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

  process.stdout.write(
    `\n✓ 已清空边缘缓存（${new Date().toLocaleString("zh-CN")}）\n` +
      `  已缓存过的访客仍可能在自己浏览器的 TTL 窗口内看到旧版，属正常现象。\n\n`
  );
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("flush-cache.mjs")) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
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
    await purgeCache({ dryRun, waitSeconds });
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
