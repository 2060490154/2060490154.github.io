/**
 * Estimate reading time in minutes for mixed Chinese + English Markdown.
 * - Strips fenced code blocks and markdown punctuation noise
 * - Counts CJK characters (~350 chars/min) and Latin words (~200 words/min)
 */
export function getReadingMinutes(markdown = ""): number {
  const plain = markdown
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, " ")
    .replace(/`[^`\r\n]+`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~\-|]/g, " ");

  const cjkChars = (plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latinWords = (
    plain
      .replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ")
      .match(/[A-Za-z0-9]+/g) || []
  ).length;

  const minutes = cjkChars / 350 + latinWords / 200;
  return Math.max(1, Math.ceil(minutes));
}
