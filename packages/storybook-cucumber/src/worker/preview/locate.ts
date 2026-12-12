// Where the preview's support code calls were made. In `storybook dev`, the stacks sent to the dev
// server (`./devServer.ts`), which maps them with its source maps as browser mode's main
// does (`../../core/preset/previewPlugin.ts`, the plugin's `devServerLocate`). In a static build (no
// server, no source maps), or without an answer (the dev server's error, warned; the connection
// lost; none in 5 s, Storybook's own request timeout), each stack's first frame as the browser has
// it, from the page's folder (a built asset's `assets/…`), as Storybook's own panel shows a story's
// frames. The preview only.
import {
  type Locate,
  stackLocate,
} from "@lotun/vitest-cucumber/internal/platform";
import { askDevServer } from "./devServer.ts";

/** The page's folder's path (its `location`: the addon's types have no DOM). */
const pageFolder = () =>
  new URL(
    "./",
    (globalThis as { location?: { href: string } }).location?.href ??
      "http://localhost/",
  ).pathname;

/**
 * The preview's `locate`: the dev server's (asked with `ask`: the page's own connection's), else
 * each stack's first frame from the page's folder.
 */
export const previewLocate = (ask = askDevServer): Locate => {
  const raw = stackLocate(pageFolder());
  return async (stacks) => {
    const located = await ask(
      "locate",
      { stacks: [...stacks] },
      "locate the support code's calls",
    );
    return located
      ? located.map((location) => location ?? undefined)
      : raw(stacks);
  };
};
