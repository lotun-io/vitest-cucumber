// A page module the preview's Vite plugin serves code of its own for (`./previewPlugin.ts`): the
// page imports a placeholder, one of the addon's own files (`worker/preview/<name>`, its exports'
// types), and the plugin resolves that import to an id of the module's (not a file: `\0`, which
// Vite serves as `/@id/__x00__…`, `no-cache`), whose code it writes (`./supportModule.ts`,
// `./featuresModule.ts`). Not the placeholder's path: a file in `node_modules`, Vite would serve it
// with its dependencies' version (`?v=`) as `immutable`, and the browser keep it across reloads
// and restarts (Vite 6 does so for the id too: `./uncachedModules.ts`). Main only.
import { withoutQuery } from "@lotun/vitest-cucumber/internal/core";
import { slash } from "../../utils/slash.ts";
import { ownModule } from "../utils/ownModule.ts";

/** A module served in place of a placeholder. */
export interface Placeholder {
  /** The module's id. */
  id: string;
  /** Whether Vite's module `id` is the placeholder's (any query). */
  is: (id: string) => boolean;
  /** Whether an import's `source` may be the placeholder's (`./<name>.ts`, `.mjs`): resolved then. */
  mayBe: (source: string) => boolean;
}

/** The module of id `id`, served for the placeholder `worker/preview/<name>`. */
export const placeholderOf = (name: string, id: string): Placeholder => {
  // Its path as Vite writes ids (`/`, on Windows too).
  const file = slash(ownModule(`worker/preview/${name}`));
  const source = new RegExp(`(?:^|/)${name}(?:\\.[cm]?[jt]s)?$`);
  return {
    id,
    is: (moduleId) => slash(withoutQuery(moduleId)) === file,
    mayBe: (imported) => source.test(withoutQuery(imported)),
  };
};
