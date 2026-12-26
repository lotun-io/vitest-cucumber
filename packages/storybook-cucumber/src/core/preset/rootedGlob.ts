// Storybook's preview: an `import` glob from the project's root, for Vite's `optimizeDeps.entries`
// (`./previewPlugin.ts`). Storybook's Vite root is its own, so a glob must be absolute there: the
// root, escaped (tinyglobby's `convertPathToPattern`: Vite reads every entry as a glob, where `[x]`
// or `(copy)` in a path would match nothing), then the glob as written (its own escapes kept; on
// Windows already with `/`: the plugin's configuration). An absolute glob as it is; a negated one
// (`!old/**`) its `!` in front. Main only.
import { withGlobPath } from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import { convertPathToPattern } from "tinyglobby";

/** `glob` from `root`, as an absolute glob. */
export const rootedGlob = (root: string, glob: string) =>
  withGlobPath(glob, (from) =>
    path.isAbsolute(from) ? from : `${convertPathToPattern(root)}/${from}`,
  );
