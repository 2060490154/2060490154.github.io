/**
 * Shiki transformer for `{1, 5-6}` line highlighting in code fence metadata.
 *
 * Similar to `transformerMetaHighlight` from `@shikijs/transformers`, but
 * tolerates whitespace inside the braces so existing posts keep working.
 */
const parseLineRanges = raw => {
  const lines = new Set();
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [startRaw, endRaw = startRaw] = trimmed.split("-");
    const start = Number(startRaw);
    const end = Number(endRaw);
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    for (
      let line = Math.min(start, end);
      line <= Math.max(start, end);
      line++
    ) {
      lines.add(line);
    }
  }
  return lines;
};

export const transformerMetaHighlight = ({
  className = "highlighted",
} = {}) => ({
  line(node, lineNumber) {
    const rawMeta = this.options.meta?.__raw;
    if (!rawMeta) return;

    const match = rawMeta.match(/(?<=^|\s)\{\s*([\d,\s-]+?)\s*\}/);
    if (!match) return;

    if (parseLineRanges(match[1]).has(lineNumber)) {
      this.addClassToHast(node, className);
    }
  },
});
