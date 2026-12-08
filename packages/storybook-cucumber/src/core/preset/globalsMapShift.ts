// Storybook's bug (storybookjs/storybook#38088, `@storybook/builder-vite` 11.0.2): in `storybook
// dev`, its globals transform puts two lines before a module that imports one of Storybook's own
// packages (`storybook/test`, …) and returns `map: null`, so the module's map is read two lines off
// (its frames, DevTools, the dev server's locator: `./previewPlugin.ts`). This plugin runs after it
// (`post`, added after Storybook's plugins) and gives those two lines their map: the module
// unchanged, each of its lines two below the one it was. Only while the map so far still lacks
// them (it covers the module without its first two lines): once Storybook maps them, nothing.
// Drop it once #38088 is fixed. Main only.
import MagicString from "magic-string";
import type { Plugin } from "vite";

/** What Storybook's two lines call (`ensurePreviewRuntimePrecedesGlobals`). */
const setup = "__sbInitializePreviewGlobals";

/** The length of Storybook's two lines, if `code` starts with them. */
const prependedLength = (code: string) => {
  if (!code.startsWith(`import { setup as ${setup} } from `)) {
    return undefined;
  }
  const first = code.indexOf("\n");
  const second = code.indexOf("\n", first + 1);
  return first !== -1 &&
    second !== -1 &&
    code.slice(first + 1, second) === `${setup}();`
    ? second + 1
    : undefined;
};

/** The preview's plugin shifting Storybook's globals transform's map (`storybook dev` only). */
export const globalsMapShift = (): Plugin => ({
  name: "storybook-cucumber:globals-map-shift",
  apply: "serve",
  enforce: "post",
  transform: {
    filter: { code: { include: setup } },
    handler(code, id) {
      const length = prependedLength(code);
      if (length === undefined) {
        return undefined;
      }
      // The map so far: one group of mappings a line. Two lines fewer than the module's: Storybook's
      // two lines aren't in it.
      const mapped = this.getCombinedSourcemap().mappings.split(";").length;
      if (mapped > code.split("\n").length - 2) {
        return undefined;
      }
      const shifted = new MagicString(code.slice(length));
      shifted.prepend(code.slice(0, length));
      return {
        code,
        map: shifted.generateMap({ source: id, hires: "boundary" }),
      };
    },
  },
});
