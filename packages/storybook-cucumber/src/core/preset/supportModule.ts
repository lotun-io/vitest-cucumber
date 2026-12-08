// The code of Storybook's preview's support module: the support files' import, and the run they're
// loaded for (the project's root, the run's options), written in as Storybook builds (the preview,
// dev or a static build, needs no server). The page imports the placeholder module
// (`../../worker/preview/support.ts`, its exports' types); the preset's Vite plugin resolves that
// import to an id of its own (`previewSupportId`) and serves this code for it. Not the
// placeholder's path: a file in `node_modules`, Vite would serve it with its dependencies' version
// (`?v=`) as `immutable`, and the browser keep it across reloads and restarts (a list of support
// files gone stale); its own id is served `no-cache`. Main only.
import { importSupportCode } from "@lotun/vitest-cucumber/internal/core";
import type { FeatureRun } from "@lotun/vitest-cucumber/internal/platform";
import { slash } from "../../utils/slash.ts";
import { ownModule } from "../utils/ownModule.ts";
import { stringify } from "../utils/stringify.ts";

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

/** The support module's code: the support files (absolute, in order), the run they're loaded for. */
export const supportModuleCode = ({
  supportFiles,
  run,
}: {
  supportFiles: readonly string[];
  run: FeatureRun;
}) =>
  `export const support = { importSupport: ${importSupportCode(supportFiles)}, run: ${stringify(run)} };`;
