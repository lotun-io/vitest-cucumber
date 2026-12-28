// The code of Storybook's preview's support module: the support files' import, and the run they're
// loaded for (the project's root, the run's options), and the project's Vitest timeouts and tags
// (`./vitestSettings.ts`), written in as Storybook builds (the preview,
// dev or a static build, needs no server). The page imports the placeholder module
// (`../../worker/preview/support.ts`, its exports' types); the preset's Vite plugin resolves that
// import to an id of its own (`previewSupportId`) and serves this code for it (`./placeholder.ts`:
// served `no-cache`, so the browser never keeps a list of support files gone stale).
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
import { previewSupportId } from "../../utils/names.ts";
import type { PreviewSupport } from "../../worker/preview/support.ts";
import { placeholderOf } from "./placeholder.ts";

/** The preview's support module, in place of its placeholder (`worker/preview/support`). */
export const previewSupportPlaceholder = placeholderOf(
  "support",
  previewSupportId,
);

/** Its hot update (the support code changed) reloads the page; no code in a build. */
const reloadOnUpdate =
  "if (import.meta.hot) import.meta.hot.accept(() => location.reload());";

/**
 * The support module's code: the support files (absolute, in order), the run they're loaded for, the
 * project's Vitest settings (`Infinity` as `null`, JSON's: no limit, as in a page Vitest runs), and the page reloaded as it's updated.
 */
export const supportModuleCode = ({
  supportFiles,
  run,
  vitest,
}: {
  supportFiles: readonly string[];
} & Pick<PreviewSupport, "run" | "vitest">) =>
  [
    `export const support = { importSupport: ${importSupportCode(supportFiles, { told: false })}, run: ${stringify(run)}, vitest: ${stringify(vitest)} };`,
    reloadOnUpdate,
    "",
  ].join("\n");
