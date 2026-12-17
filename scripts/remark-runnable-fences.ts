import { createHash } from "node:crypto";
import { visit } from "unist-util-visit";
import { render } from "ondine/compiler";
import { siteConfig } from "../src/site.config";

const RUNNABLE = new Set(siteConfig.runnableFences as readonly string[]);

type Attr = { type: "mdxJsxAttribute"; name: string; value: string };

/**
 * Compiles a ```!mermaid fence to SVG with ondine (Rust → WebAssembly, no DOM),
 * so the diagram ships in the HTML and mermaid.js never reaches the reader.
 * The SVG paints through `--ondine-*` custom properties, which
 * `src/critical.css` sets per colour scheme.
 */
function mermaidAttrs(code: string, index: number): Attr[] {
  const hash = createHash("sha1").update(code).digest("hex").slice(0, 6);
  try {
    const { svg } = render(code, {
      fontSize: 14,
      idPrefix: `m${index}-${hash}-`,
    });
    return [{ type: "mdxJsxAttribute", name: "svg", value: svg }];
  } catch (error) {
    const line = (error as { line?: number }).line;
    const where = line ? ` (line ${line})` : "";
    const message = `${error instanceof Error ? error.message : String(error)}${where}`;
    console.warn(`[mermaid] ${message}`);
    return [{ type: "mdxJsxAttribute", name: "error", value: message }];
  }
}

/** Build-time renderers by fence language; their attributes go to `<RunnableFence>`. */
const PRERENDER: Record<string, (code: string, index: number) => Attr[]> = {
  mermaid: mermaidAttrs,
};

/**
 * Converts ```!lang fences into `<RunnableFence>` when `lang` is listed in
 * `siteConfig.runnableFences`. The `!` prefix is required — without it, the
 * fence stays normal highlighted/source code.
 */
export function remarkRunnableFences() {
  return (tree: any) => {
    let count = 0;
    visit(tree, (node: any, index: number | undefined, parent: any) => {
      if (node.type !== "code") return;
      if (!parent || typeof index !== "number") return;
      const raw = (node.lang || "").trim();
      if (!raw.startsWith("!")) return;

      const lang = raw.slice(1).trim();
      if (!lang || !RUNNABLE.has(lang)) return;

      // Replace with <RunnableFence lang="..." code={`...`} [svg|error=...] />
      const value = String(node.value ?? "");
      const extra = PRERENDER[lang]?.(value, count++) ?? [];
      parent.children[index] = {
        type: "mdxJsxFlowElement",
        name: "RunnableFence",
        attributes: [
          { type: "mdxJsxAttribute", name: "lang", value: lang },
          { type: "mdxJsxAttribute", name: "code", value },
          ...extra,
        ],
        children: [],
      };
    });
  };
}
