import type { FontStyle, FontWeight } from "satori";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SITE } from "../config";

export type FontOptions = {
  name: string;
  data: ArrayBuffer;
  weight: FontWeight | undefined;
  style: FontStyle | undefined;
};

type CjkPoolFonts = {
  regular: ArrayBuffer | null;
  bold: ArrayBuffer | null;
};

const FONT_TIMEOUT_MS = 8000;
const BATCH_WINDOW_MS = 10;

const CJK_REMOTE_CONFIGS = [
  {
    localFile: "cjk-regular.ttf",
    fontQuery: "Noto+Sans+SC:wght@400",
    weight: 400,
  },
  {
    localFile: "cjk-bold.ttf",
    fontQuery: "Noto+Sans+SC:wght@700",
    weight: 700,
  },
] as const;

const localFontCache = new Map<string, ArrayBuffer>();
const poolFontCache = new Map<string, Promise<CjkPoolFonts>>();

let sharedNonAsciiPool: Set<string> | null = null;
let batchTimer: ReturnType<typeof setTimeout> | null = null;
let batchWaiters: Array<(fonts: CjkPoolFonts) => void> = [];

function getFontDiskCacheDir(): string {
  return (
    process.env.OG_FONT_CACHE_DIR ||
    path.resolve(process.cwd(), "node_modules/.cache/blog-og-fonts")
  );
}

function readLocalFont(fileName: string): ArrayBuffer | null {
  if (localFontCache.has(fileName)) {
    return localFontCache.get(fileName) ?? null;
  }
  const localFontPath = path.resolve(
    process.cwd(),
    `src/assets/fonts/${fileName}`
  );
  if (!fs.existsSync(localFontPath)) return null;
  const buffer = fs.readFileSync(localFontPath);
  const data = Uint8Array.from(buffer).buffer;
  localFontCache.set(fileName, data);
  return data;
}

function cleanYamlScalar(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function collectMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectMarkdownFiles(full));
    } else if (
      entry.isFile() &&
      /\.(?:md|mdx)$/i.test(entry.name) &&
      !entry.name.startsWith("_")
    ) {
      out.push(full);
    }
  }
  return out.sort();
}

function ensureSharedPool(): Set<string> {
  if (sharedNonAsciiPool) return sharedNonAsciiPool;

  const chars = new Set<string>();
  const addNonAscii = (value: string) => {
    for (const ch of value) {
      if ((ch.codePointAt(0) ?? 0) > 0x7f) chars.add(ch);
    }
  };

  addNonAscii(`${SITE.title}${SITE.desc}${SITE.author}${SITE.website}by`);

  const blogDir = path.resolve(process.cwd(), "src/content/blog");
  try {
    for (const file of collectMarkdownFiles(blogDir)) {
      const source = fs.readFileSync(file, "utf8");
      const fm = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!fm) continue;
      for (const key of ["title", "author"]) {
        const match = fm[1].match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
        if (match) addNonAscii(cleanYamlScalar(match[1]));
      }
    }
  } catch {
    // Caller texts are always merged below as well, so pool stays a superset.
  }

  sharedNonAsciiPool = chars;
  return chars;
}

function addToSharedPool(text: string): void {
  const pool = ensureSharedPool();
  for (const ch of text) {
    if ((ch.codePointAt(0) ?? 0) > 0x7f) pool.add(ch);
  }
}

function getSortedPoolSnapshot(): string {
  return [...ensureSharedPool()]
    .sort((a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0))
    .join("");
}

function readFileArrayBuffer(filePath: string): ArrayBuffer | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    return buffer.byteLength > 0 ? Uint8Array.from(buffer).buffer : null;
  } catch {
    return null;
  }
}

function writeDiskCache(
  cacheDir: string,
  hash: string,
  data: ArrayBuffer,
  weight: number
): void {
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    const fontName = `${hash}.ttf`;
    const targetPath = path.join(cacheDir, fontName);
    const tmpPath = path.join(
      cacheDir,
      `.${hash}.${process.pid}.${Date.now()}.tmp`
    );
    fs.writeFileSync(tmpPath, new Uint8Array(data));
    fs.renameSync(tmpPath, targetPath);

    const latestPath = path.join(cacheDir, `latest-${weight}.json`);
    const latestTmp = `${latestPath}.${process.pid}.tmp`;
    fs.writeFileSync(latestTmp, JSON.stringify({ file: fontName }));
    fs.renameSync(latestTmp, latestPath);
  } catch {
    // Disk cache is best-effort; read-only cache dirs must not fail the build.
  }
}

function readLatestFallbackFont(
  cacheDir: string,
  weight: number
): ArrayBuffer | null {
  try {
    const latestPath = path.join(cacheDir, `latest-${weight}.json`);
    if (!fs.existsSync(latestPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(latestPath, "utf8")) as {
      file?: unknown;
    };
    if (
      typeof parsed.file !== "string" ||
      !/^[a-f0-9]{64}\.ttf$/.test(parsed.file)
    ) {
      return null;
    }
    return readFileArrayBuffer(path.join(cacheDir, parsed.file));
  } catch {
    return null;
  }
}

async function fetchGoogleFont(
  fontQuery: string,
  text: string
): Promise<ArrayBuffer | null> {
  try {
    const api = `https://fonts.googleapis.com/css2?family=${fontQuery}&text=${encodeURIComponent(text)}`;
    const cssRes = await fetch(api, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1",
      },
      signal: AbortSignal.timeout(FONT_TIMEOUT_MS),
    });
    if (!cssRes.ok) {
      throw new Error(`HTTP ${cssRes.status}`);
    }
    const css = await cssRes.text();
    const resource = css.match(
      /src: url\((.+?)\) format\('(opentype|truetype)'\)/
    );
    if (!resource) {
      throw new Error("Font URL not found in CSS response");
    }

    const fontRes = await fetch(resource[1], {
      signal: AbortSignal.timeout(FONT_TIMEOUT_MS),
    });
    if (!fontRes.ok) {
      throw new Error(`Font download failed with HTTP ${fontRes.status}`);
    }

    return await fontRes.arrayBuffer();
  } catch (error) {
    console.warn(
      `[OG Font] Failed to fetch ${fontQuery}: ${error instanceof Error ? error.message : String(error)}`
    );
    return null;
  }
}

async function resolvePoolFont(
  localFile: string,
  fontQuery: string,
  weight: number,
  sortedPool: string
): Promise<ArrayBuffer | null> {
  const local = readLocalFont(localFile);
  if (local) return local;

  const cacheDir = getFontDiskCacheDir();
  const hash = createHash("sha256")
    .update(`${fontQuery}:${sortedPool}`)
    .digest("hex");
  const exactDiskPath = path.join(cacheDir, `${hash}.ttf`);

  // Exact character-pool cache hit: zero network requests (works offline).
  const exactCached = readFileArrayBuffer(exactDiskPath);
  if (exactCached) return exactCached;

  const fetched = await fetchGoogleFont(fontQuery, sortedPool);
  if (fetched) {
    writeDiskCache(cacheDir, hash, fetched, weight);
    return fetched;
  }

  // Graceful fallback when pool expanded offline or first fetch failed.
  const fallback = readLatestFallbackFont(cacheDir, weight);
  if (fallback) {
    console.warn(
      `[OG Font] Using disk-cached fallback for Noto Sans SC weight ${weight}.`
    );
  }
  return fallback;
}

function getCjkFontsForPool(sortedPool: string): Promise<CjkPoolFonts> {
  const cached = poolFontCache.get(sortedPool);
  if (cached) return cached;
  const promise = Promise.all(
    CJK_REMOTE_CONFIGS.map(cfg =>
      resolvePoolFont(cfg.localFile, cfg.fontQuery, cfg.weight, sortedPool)
    )
  ).then(([regular, bold]) => ({ regular, bold }));
  poolFontCache.set(sortedPool, promise);
  return promise;
}

/**
 * Coalesce concurrent OG requests in a short batch window so all characters
 * are merged into one pool snapshot before fetching (one font per weight).
 */
function requestCjkPoolFonts(text: string): Promise<CjkPoolFonts> {
  addToSharedPool(text);
  return new Promise<CjkPoolFonts>(resolve => {
    batchWaiters.push(resolve);
    if (batchTimer) return;
    batchTimer = setTimeout(() => {
      batchTimer = null;
      const waiters = batchWaiters;
      batchWaiters = [];
      const sortedPool = getSortedPoolSnapshot();
      void getCjkFontsForPool(sortedPool).then(fonts => {
        for (const resolveOne of waiters) resolveOne(fonts);
      });
    }, BATCH_WINDOW_MS);
  });
}

async function loadGoogleFonts(text: string): Promise<FontOptions[]> {
  const latinConfigs: Array<{
    name: string;
    fontQuery: string;
    localFile: string;
    weight: FontWeight;
    style: FontStyle;
  }> = [
    {
      name: "Adwaita Mono",
      fontQuery: "IBM+Plex+Mono",
      localFile: "regular.ttf",
      weight: 400,
      style: "normal",
    },
    {
      name: "Adwaita Mono",
      fontQuery: "IBM+Plex+Mono:wght@700",
      localFile: "bold.ttf",
      weight: 700,
      style: "normal",
    },
  ];

  const fonts: FontOptions[] = [];

  for (const cfg of latinConfigs) {
    const data =
      readLocalFont(cfg.localFile) ??
      (await fetchGoogleFont(cfg.fontQuery, text));
    if (data) {
      fonts.push({
        name: cfg.name,
        data,
        weight: cfg.weight,
        style: cfg.style,
      });
    }
  }

  const hasNonAscii = [...text].some(ch => (ch.codePointAt(0) ?? 0) > 0x7f);

  if (hasNonAscii) {
    const pooled = await requestCjkPoolFonts(text);
    const entries: Array<[ArrayBuffer | null, FontWeight]> = [
      [pooled.regular, 400],
      [pooled.bold, 700],
    ];
    for (const [data, weight] of entries) {
      if (data) {
        fonts.push({
          name: "Noto Sans SC",
          data,
          weight,
          style: "normal",
        });
      }
    }
  }

  if (fonts.length === 0) {
    throw new Error("No fonts could be loaded for OG image generation");
  }

  return fonts;
}

export default loadGoogleFonts;
