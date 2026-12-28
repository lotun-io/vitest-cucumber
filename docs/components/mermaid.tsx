"use client";
// A diagram of a `mermaid` code block (`source.config.ts`), drawn in the page, in its theme: Mermaid
// is loaded by the pages that have one.
import { useEffect, useId, useState } from "react";

/** Calls `onChange` as the page turns dark or light (a class of `<html>`). */
const onThemeChange = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => {
    observer.disconnect();
  };
};

const draw = async (id: string, chart: string) => {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    // The page's font by name: with `inherit` Mermaid 13 measures a line too low, and lines overlap.
    fontFamily: getComputedStyle(document.body).fontFamily,
    theme: document.documentElement.classList.contains("dark")
      ? "dark"
      : "default",
  });
  return (await mermaid.render(id, chart)).svg;
};

export function Mermaid({ chart }: { chart: string }) {
  const id = `mermaid-${useId().replaceAll(/\W/g, "")}`;
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let shown = true;
    const redraw = () => {
      draw(id, chart).then(
        (drawn) => {
          if (shown) setSvg(drawn);
        },
        (error: unknown) => {
          console.error(error);
        },
      );
    };
    redraw();
    const stop = onThemeChange(redraw);
    return () => {
      shown = false;
      stop();
    };
  }, [id, chart]);
  return <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} />;
}
