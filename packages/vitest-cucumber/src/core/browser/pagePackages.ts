// What a page needs of Vite for the plugin's browser code: the packages it imports pre-bundled as
// Vite starts (`./browserPackages.ts`), the plugin and its runtime never (one copy of each module),
// the plugin always the project's copy, and the folders served (its modules loaded by path:
// `./servedOwnFiles.ts`); a plugin built on this one (`../plugin/extension.ts`) adds its own package
// and folder to them. Browser mode's (`../browserMode.ts`), and a page Vitest doesn't run:
// Storybook's preview, the addon's (`@lotun/vitest-cucumber/internal/core`'s). Main only.
import { slash } from "../../utils/slash.ts";
import type { PluginExtension } from "../plugin/extension.ts";
import { ownRoot } from "../utils/ownModule.ts";
import {
  browserDeduped,
  browserDependencies,
  browserExcluded,
} from "./browserPackages.ts";

/**
 * A page's packages, with `extension`'s: `optimizeDeps.include`'s and `exclude`'s,
 * `resolve.dedupe`'s, and the folders Vite serves it (`server.fs.allow`'s, with `/`).
 */
export const pagePackages = (
  extension?: Pick<PluginExtension, "packageName" | "folder">,
) => ({
  include: [...browserDependencies],
  exclude: [...browserExcluded, ...(extension ? [extension.packageName] : [])],
  dedupe: [...browserDeduped, ...(extension ? [extension.packageName] : [])],
  folders: [ownRoot, ...(extension ? [extension.folder] : [])].map(slash),
});
