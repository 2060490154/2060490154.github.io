/**
 * Shiki transformer that adds a filename badge above code blocks.
 *
 * Supports `file="name"` (AstroPaper v7) and `title="name"` (used by older
 * posts in this blog). The badge is positioned above the top-left corner of
 * the code block with a small status dot, similar to AstroPaper's v2 style.
 */
export const transformerFileName = ({ hideDot = false } = {}) => ({
  pre(node) {
    const rawMeta = this.options.meta?.__raw?.trim();
    if (!rawMeta) return;

    const metaMap = new Map();
    for (const item of rawMeta.split(/\s+/)) {
      const eq = item.indexOf("=");
      if (eq <= 0 || eq === item.length - 1) continue;
      const key = item.slice(0, eq);
      const value = item.slice(eq + 1).replace(/["'`]/g, "");
      if (key && value) metaMap.set(key, value);
    }

    const fileName = metaMap.get("file") ?? metaMap.get("title");
    if (!fileName) return;

    this.addClassToHast(node, "code-with-filename");

    node.children.push({
      type: "element",
      tagName: "span",
      properties: {
        class: ["code-filename", ...(hideDot ? ["no-dot"] : [])],
      },
      children: [{ type: "text", value: fileName }],
    });
  },
});
