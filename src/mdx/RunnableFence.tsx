import type { ReactElement } from "react";
import { siteConfig } from "@/site.config";
import { ZoomLightbox } from "@/components/ZoomLightbox";

const ALLOWED = new Set(siteConfig.runnableFences as readonly string[]);

/** Props `scripts/remark-runnable-fences.ts` sets on a fence at build time. */
type FenceProps = { code: string; svg?: string; error?: string };

const RENDERERS: Record<string, (props: FenceProps) => ReactElement> = {
  mermaid: (props) => <MermaidFence {...props} />,
};

function PlainFence({ lang, code }: { lang: string; code: string }) {
  return (
    <div className="code-block" data-lang={lang}>
      <pre className="text-sm font-mono p-4 overflow-x-auto bg-muted">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Renders a runnable fence (`!lang`) using `siteConfig.runnableFences` +
 * registered handlers in `RENDERERS`. Misconfigured entries fall back to source.
 */
export function RunnableFence({ lang, ...props }: FenceProps & { lang: string }) {
  if (!ALLOWED.has(lang)) return <PlainFence lang={lang} code={props.code} />;
  const render = RENDERERS[lang];
  if (!render) return <PlainFence lang={lang} code={props.code} />;
  return render(props);
}

/**
 * A ```!mermaid fence, already compiled to SVG by ondine at build time. Its
 * colours come from the `--ondine-*` variables in `src/critical.css`, so the
 * same markup follows the light and dark schemes without re-rendering.
 */
function MermaidFence({ code, svg, error }: FenceProps) {
  if (error || !svg) {
    return (
      <pre className="my-6 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-xs text-destructive overflow-x-auto">
        mermaid error: {error ?? "diagram was not compiled"}
        {"\n\n"}
        {code}
      </pre>
    );
  }
  return (
    <ZoomLightbox className="my-8">
      <div className="flex justify-center rounded-md border border-border bg-card p-6 overflow-x-auto">
        <div
          className="mermaid-host min-w-0"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </ZoomLightbox>
  );
}

// re-export for convenience
export const __runnableLangs = siteConfig.runnableFences;
