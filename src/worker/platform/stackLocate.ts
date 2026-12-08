// Where a page's support code calls were made, read from their stacks as the browser has them, for
// a page with no server to ask (Storybook's static build: no source maps either): each stack's first
// frame, its script's path from `base` (the page's folder's path: a built asset's `assets/…`; the
// parser gives a URL's frame as its path, its query dropped here), its line and column the script's
// own. Vitest-free.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import type { Locate } from "./locate.ts";

/** Where `stack`'s first frame is: its script from `base`, else its URL as it is. */
const locationOf = (
  stack: string,
  base: string,
): DefinitionLocation | undefined => {
  const [first] = parseStacktrace(stack, { ignoreStackEntries: [] });
  if (!first) {
    return undefined;
  }
  const file = first.file.split("?")[0] ?? first.file;
  const uri = file.startsWith(base) ? file.slice(base.length) : file;
  return { uri, line: first.line, column: first.column };
};

/** Locates each stack's first frame from `base` (a folder's path, ending with `/`). */
export const stackLocate =
  (base: string): Locate =>
  (stacks) =>
    Promise.resolve(stacks.map((stack) => locationOf(stack, base)));
