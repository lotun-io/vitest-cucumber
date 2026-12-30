// The code of Storybook's preview's support module: the support files' import, and the run they're
// loaded for (the project's root, the run's options), and the project's Vitest timeouts and tags
// (`./vitestSettings.ts`), written in as Storybook builds (the preview,
// dev or a static build, needs no server). The page imports the placeholder module
// (`../../worker/preview/supportModule.ts`, its exports' types); the preset's Vite plugin resolves
// that import to an id of its own (`previewSupportId`) and serves this code for it (`./placeholder.ts`:
// served `no-cache`, so the browser never keeps a list of support files gone stale).
// In `storybook dev` its importer accepts its hot update and reloads the page
// (`../../worker/preview/support.ts`): a support file changed, a module one imports, or their
// list (`./devWatch.ts`). The support files are its dynamic imports, so no support code runs for the
// update. Were nothing to accept it, it would end at Storybook's annotations, set up again in place
// (the addon's `beforeAll` too, on a runtime made again), while the browser runs only the changed
// file a second time: a runtime of that file's steps and hooks alone. Main only.
import {
  importSupportCode,
  stringify,
} from "@lotun/vitest-cucumber/internal/core";
import { previewSupportId } from "../../utils/names.ts";
import type { PreviewSupport } from "../../worker/preview/supportModule.ts";
import { placeholderOf } from "./placeholder.ts";

/** The preview's support module, in place of its placeholder (`worker/preview/supportModule`). */
export const previewSupportPlaceholder = placeholderOf(
  "supportModule",
  previewSupportId,
);

/**
 * The support module's code: the support files (absolute, in order), the run they're loaded for, the
 * project's Vitest settings (`Infinity` as `null`, JSON's: no limit, as in a page Vitest runs).
 */
export const supportModuleCode = ({
  supportFiles,
  run,
  vitest,
}: {
  supportFiles: readonly string[];
} & Pick<PreviewSupport, "run" | "vitest">) =>
  `export const support = { importSupport: ${importSupportCode(supportFiles, { told: false })}, run: ${stringify(run)}, vitest: ${stringify(vitest)} };\n`;
