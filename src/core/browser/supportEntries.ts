// The support files as Vite's `optimizeDeps.entries` (browser mode's, `../browserPlugin.ts`; Storybook's
// preview's, `../storybook/preset/previewPlugin.ts`): Vite's scanner reads the test files at startup
// to find the packages to pre-bundle, and can't read a feature file, so it's given the support files
// the page imports, the plugin's own list (folders expanded, dot folders too: `../support/supportFiles.ts`),
// not the `import` globs (their escapes, a root with glob characters, a folder: none matched there).
// Each is a pattern of its path alone, tinyglobby's `convertPathToPattern`: Vite reads every entry as
// a glob (tinyglobby's), where `[x]` or `(copy)` in a path would match nothing.
import { convertPathToPattern } from "tinyglobby";

/** `files` as entries for Vite's scanner; a list that can't be made: none (its error is the plans'). */
export const supportEntriesOf = async (files: Promise<readonly string[]>) =>
  (await files.catch(() => [])).map(convertPathToPattern);
