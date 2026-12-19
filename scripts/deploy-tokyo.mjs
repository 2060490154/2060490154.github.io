#!/usr/bin/env node
/**
 * 将本地 dist/ 同步部署到日本 Azure 东京节点（Caddy 静态源站）。
 *
 * 自动优先使用 rsync；若本机未安装 rsync，自动降级为原生 tar-over-SSH 同步。
 *
 *   pnpm deploy:tokyo            # 先 build 再同步到 azure-tokyo:/srv/blog 并重载 Caddy
 *   pnpm deploy:tokyo --no-build # 直接同步已有 dist/
 *   pnpm deploy:tokyo --dry-run  # 仅预览
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const DEFAULT_HOST = process.env.AZURE_TOKYO_HOST || "20.46.124.41";
const DEFAULT_USER = process.env.AZURE_TOKYO_USER || "azureuser";
const DEFAULT_DIR = process.env.AZURE_TOKYO_DIR || "/srv/blog";
const DEFAULT_KEY =
  process.env.AZURE_TOKYO_KEY ||
  path.join(os.homedir(), ".ssh", "azure_tokyo_ed25519");

export function canDeployTokyo() {
  return existsSync(DEFAULT_KEY);
}

function hasCommand(cmd) {
  const probe = spawnSync(process.platform === "win32" ? "where" : "which", [
    cmd,
  ]);
  return probe.status === 0;
}

function run(cmd, argv, options = {}) {
  const result = spawnSync(cmd, argv, {
    stdio: "inherit",
    shell: process.platform === "win32" && cmd === "pnpm",
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`命令执行失败：${cmd} ${argv.join(" ")}`);
  }
  return result;
}

export function deployTokyo({ build = true, dryRun = false } = {}) {
  if (!existsSync(DEFAULT_KEY)) {
    throw new Error(`找不到 SSH 私钥：${DEFAULT_KEY}`);
  }

  if (build) {
    process.stdout.write("→ 正在构建生产产物（pnpm build）…\n");
    run("pnpm", ["build"]);
  }

  const distDir = path.resolve(process.cwd(), "dist");
  if (!existsSync(distDir)) {
    throw new Error("找不到 dist/ 目录，请先运行 pnpm build");
  }

  const sshOpts = [
    "-i",
    DEFAULT_KEY,
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
  ];
  const remote = `${DEFAULT_USER}@${DEFAULT_HOST}`;

  if (hasCommand("rsync")) {
    const sshCmd = `ssh ${sshOpts.map(o => `"${o}"`).join(" ")}`;
    const rsyncArgs = [
      "-az",
      "--delete",
      "--checksum",
      ...(dryRun ? ["--dry-run", "-v"] : []),
      "-e",
      sshCmd,
      `${distDir}/`,
      `${remote}:${DEFAULT_DIR}/`,
    ];
    process.stdout.write(
      `→ ${dryRun ? "[dry-run] " : ""}正在通过 rsync 同步 dist/ 到 ${remote}:${DEFAULT_DIR}/ …\n`
    );
    run("rsync", rsyncArgs);
  } else {
    if (dryRun) {
      process.stdout.write(
        `→ [dry-run] 将通过 tar-over-SSH 同步 dist/ 到 ${remote}:${DEFAULT_DIR}/\n`
      );
      return;
    }
    process.stdout.write(
      `→ 本机未安装 rsync，正在通过 tar-over-SSH 同步 dist/ 到 ${remote}:${DEFAULT_DIR}/ …\n`
    );
    const tarResult = spawnSync("tar", ["-C", distDir, "-czf", "-", "."], {
      maxBuffer: 50 * 1024 * 1024,
    });
    if (tarResult.status !== 0) {
      throw new Error("打包 dist/ 失败");
    }
    run(
      "ssh",
      [
        ...sshOpts,
        remote,
        `rm -rf /tmp/blog.next && mkdir -p /tmp/blog.next && tar -C /tmp/blog.next -xzf - && rsync -a --delete /tmp/blog.next/ ${DEFAULT_DIR}/ && rm -rf /tmp/blog.next`,
      ],
      { input: tarResult.stdout, stdio: ["pipe", "inherit", "inherit"] }
    );
  }

  if (dryRun) {
    process.stdout.write(
      "→ [dry-run] 将平滑重载东京节点 Caddy（更新 Early Hints 配置）\n"
    );
    return;
  }

  process.stdout.write("→ 平滑重载东京节点 Caddy…\n");
  run("ssh", [...sshOpts, remote, "sudo systemctl reload caddy"]);

  process.stdout.write("✓ 日本 Azure 东京节点部署完成（https://ljx520.me/）\n");
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("deploy-tokyo.mjs")
) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const build = !args.includes("--no-build");

  try {
    deployTokyo({ build, dryRun });
  } catch (error) {
    process.stderr.write(
      `\n✗ ${error instanceof Error ? error.message : String(error)}\n\n`
    );
    process.exit(1);
  }
}
