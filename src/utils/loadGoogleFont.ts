import type { FontStyle, FontWeight } from "satori";
import fs from "node:fs";
import path from "node:path";

export type FontOptions = {
  name: string;
  data: ArrayBuffer;
  weight: FontWeight | undefined;
  style: FontStyle | undefined;
};

const FONT_TIMEOUT_MS = 8000;
const remoteFontCache = new Map<string, ArrayBuffer | null>();

function readLocalFont(fileName: string): ArrayBuffer | null {
  const localFontPath = path.resolve(
    process.cwd(),
    `src/assets/fonts/${fileName}`
  );
  if (!fs.existsSync(localFontPath)) return null;
  const buffer = fs.readFileSync(localFontPath);
  return Uint8Array.from(buffer).buffer;
}

async function fetchGoogleFont(
  fontQuery: string,
  text: string
): Promise<ArrayBuffer | null> {
  const cacheKey = `${fontQuery}:${text}`;
  if (remoteFontCache.has(cacheKey)) {
    return remoteFontCache.get(cacheKey) ?? null;
  }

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

    const data = await fontRes.arrayBuffer();
    remoteFontCache.set(cacheKey, data);
    return data;
  } catch (error) {
    console.warn(
      `[OG Font] Failed to fetch ${fontQuery}: ${error instanceof Error ? error.message : String(error)}`
    );
    remoteFontCache.set(cacheKey, null);
    return null;
  }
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

  // Load CJK fallback font when text contains non-ASCII characters (e.g. Chinese)
  const nonAscii = [
    ...new Set([...text].filter(ch => (ch.codePointAt(0) ?? 0) > 0x7f)),
  ].join("");

  if (nonAscii.length > 0) {
    const cjkConfigs: Array<{
      localFile: string;
      fontQuery: string;
      weight: FontWeight;
    }> = [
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
    ];

    const cjkLoaded = await Promise.all(
      cjkConfigs.map(async cfg => {
        const data =
          readLocalFont(cfg.localFile) ??
          (await fetchGoogleFont(cfg.fontQuery, nonAscii));
        return data
          ? ({
              name: "Noto Sans SC",
              data,
              weight: cfg.weight,
              style: "normal",
            } satisfies FontOptions)
          : null;
      })
    );

    for (const item of cjkLoaded) {
      if (item) fonts.push(item);
    }
  }

  if (fonts.length === 0) {
    throw new Error("No fonts could be loaded for OG image generation");
  }

  return fonts;
}

export default loadGoogleFonts;
