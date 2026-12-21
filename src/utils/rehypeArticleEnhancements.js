/**
 * Build-time rehype plugin that replaces client-side DOM mutations in PostDetails:
 * 1. Appends hoverable `#` anchor links to h2-h6 headings that have an `id`.
 * 2. Wraps `<pre><code>` blocks in `<div class="code-block relative">` with a
 *    static copy button (handled via a single delegated click listener).
 *
 * Eliminates forced synchronous layouts and `<pre>` DOM reparenting on page load.
 */
const HEADING_TAGS = new Set(["h2", "h3", "h4", "h5", "h6"]);

function addClass(properties, cls) {
  const existing = properties.className ?? properties.class;
  if (Array.isArray(existing)) {
    if (!existing.includes(cls)) existing.push(cls);
    properties.className = existing;
  } else if (typeof existing === "string" && existing.trim()) {
    const parts = existing.trim().split(/\s+/);
    if (!parts.includes(cls)) parts.push(cls);
    properties.className = parts;
  } else {
    properties.className = [cls];
  }
  delete properties.class;
}

function hasCodeChild(node) {
  return (
    Array.isArray(node.children) &&
    node.children.some(
      child => child && child.type === "element" && child.tagName === "code"
    )
  );
}

function visit(node) {
  if (!node || !Array.isArray(node.children)) return;

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    if (!child || child.type !== "element") continue;

    if (
      HEADING_TAGS.has(child.tagName) &&
      child.properties &&
      typeof child.properties.id === "string" &&
      child.properties.id.length > 0
    ) {
      addClass(child.properties, "group");
      child.children.push({
        type: "element",
        tagName: "a",
        properties: {
          className: [
            "heading-link",
            "ml-2",
            "opacity-0",
            "group-hover:opacity-100",
            "focus:opacity-100",
          ],
          href: `#${child.properties.id}`,
        },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: { ariaHidden: "true" },
            children: [{ type: "text", value: "#" }],
          },
        ],
      });
      continue;
    }

    if (child.tagName === "pre" && hasCodeChild(child)) {
      child.properties = child.properties ?? {};
      child.properties.tabIndex = "0";

      node.children[i] = {
        type: "element",
        tagName: "div",
        properties: {
          className: ["code-block", "relative"],
        },
        children: [
          child,
          {
            type: "element",
            tagName: "button",
            properties: {
              type: "button",
              className: [
                "copy-code",
                "absolute",
                "right-3",
                "-top-3",
                "rounded",
                "bg-skin-card",
                "px-2",
                "py-1",
                "text-xs",
                "leading-4",
                "text-skin-base",
                "font-medium",
              ],
            },
            children: [{ type: "text", value: "复制" }],
          },
        ],
      };
      continue;
    }

    visit(child);
  }
}

export function rehypeArticleEnhancements() {
  return tree => {
    visit(tree);
  };
}
