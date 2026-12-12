// The code of Storybook's preview's support module: the support files' import, and the run they're
// loaded for (the project's root, the run's options), written in as Storybook builds (the preview,
// dev or a static build, needs no server). The page imports the placeholder module
// (`../../worker/preview/support.ts`, its exports' types); the preset's Vite plugin resolves that
// import to an id of its own (`previewSupportId`) and serves this code for it. Not the
// placeholder's path: a file in `node_modules`, Vite would serve it with its dependencies' version
// (`?v=`) as `immutable`, and the browser keep it across reloads and restarts (a list of support
// files gone stale); its own id is served `no-cache`.
// In `storybook dev` it accepts its own hot update and reloads the page: a support file changed, a
// module one imports, or their list (`./devWatch.ts`). Vite's walk of the importers ends here, and
// the support files are its dynamic imports, so no support code runs for the update. Without it the
// update would end at Storybook's annotations, set up again in place (the addon's `beforeAll` too,
// on a runtime made again), while the browser runs only the changed file a second time: a runtime
// of that file's steps and hooks alone. Main only.
import {
  importSupportCode,
  stringify,
} from "@lotun/vitest-cucumber/internal/core";
import type { FeatureRun } from "@lotun/vitest-cucumber/internal/platform";
import { slash } from "../../utils/slash.ts";
import { ownModule } from "../utils/ownModule.ts";

/** The placeholder's path, as Vite writes ids (`/`, on Windows too). */
const supportPlaceholder = slash(ownModule("worker/preview/support"));

/** Whether Vite's module `id` is the placeholder's (any query). */
export const isPreviewSupport = (id: string) =>
  slash(id.split("?")[0] ?? "") === supportPlaceholder;

/** Whether an import's `source` may be the placeholder's (`./support.ts`, `./support.mjs`): resolved then. */
export const mayBePreviewSupport = (source: string) =>
  /(?:^|\/)support(?:\.[cm]?[jt]s)?$/.test(source.split("?")[0] ?? "");

/** The preview's support module's id: not a file (`\0`), Vite serving it as `/@id/__x00__…`. */
export const previewSupportId = "\0storybook-cucumber:preview-support";

/** Its hot update (the support code changed) reloads the page; no code in a build. */
const reloadOnUpdate =
  "if (import.meta.hot) import.meta.hot.accept(() => location.reload());";

/**
 * The support module's code: the support files (absolute, in order), the run they're loaded for,
 * and the page reloaded as it's updated.
 */
export const supportModuleCode = ({
  supportFiles,
  run,
}: {
  supportFiles: readonly string[];
  run: FeatureRun;
}) =>
  [
    `export const support = { importSupport: ${importSupportCode(supportFiles)}, run: ${stringify(run)} };`,
    reloadOnUpdate,
    "",
  ].join("\n");
