import { hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import { installVideoAnalytics } from "./lib/video-analytics";
import { preloadContentForRoute } from "./lib/content";

/** Full Tailwind bundle (deferred via index.html link). */
function findAppStylesheetLink(): HTMLLinkElement | null {
  return document.querySelector<HTMLLinkElement>(
    'link[rel="stylesheet"][href*="/assets/index-"], link[rel="preload"][as="style"][href*="/assets/index-"], link[href="/src/index.css"]',
  );
}

function isAppStylesheetActive(link: HTMLLinkElement): boolean {
  if (link.rel === "stylesheet") return true;
  if (import.meta.env.DEV) {
    return [...document.styleSheets].some((sheet) => {
      try {
        return sheet.href?.includes("index.css");
      } catch {
        return false;
      }
    });
  }
  const file = link.href.split("/").pop() ?? "";
  return [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].some((s) =>
    s.href.includes(file),
  );
}

function whenDeferredStylesReady(): Promise<void> {
  const link = findAppStylesheetLink();
  if (!link || isAppStylesheetActive(link)) return Promise.resolve();

  return new Promise((resolve) => {
    const done = () => resolve();

    const poll = window.setInterval(() => {
      if (isAppStylesheetActive(link)) {
        window.clearInterval(poll);
        done();
      }
    }, 16);

    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });

    window.setTimeout(() => {
      window.clearInterval(poll);
      done();
    }, 8000);
  });
}

function boot() {
  installVideoAnalytics();
  // The prerender loaded this route's MDX before rendering it (scripts/prerender.ts),
  // so pages like BlogPost took their synchronous branch on the server. Load it here
  // too, or the client's first render takes the Suspense branch and hydration fails.
  const content = preloadContentForRoute(window.location.pathname).catch(() => {});
  Promise.all([whenDeferredStylesReady(), content]).then(() => {
    hydrateRoot(document.getElementById("root")!, <App />);
  });
}

if (import.meta.env.DEV) {
  void import("./index.css").then(boot);
} else {
  boot();
}
