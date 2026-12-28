// The absolute path of one of the plugin's own modules, which a generated module imports by path:
// `src/`'s `.ts` while the plugin runs from its sources, `dist/`'s `.mjs` once built. Main only.
import { fileURLToPath } from "node:url";

const extension = import.meta.url.endsWith(".ts") ? ".ts" : ".mjs";

/** The module `name` (from `src/` or `dist/`, without its extension). */
export const ownModule = (name: string) =>
  fileURLToPath(new URL(`../../${name}${extension}`, import.meta.url));

/** The plugin's own folder (its package's: `src/` and `dist/` in it), a separator at its end. */
export const ownRoot = fileURLToPath(new URL("../../..", import.meta.url));
