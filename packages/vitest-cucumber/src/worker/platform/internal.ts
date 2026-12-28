// `@lotun/vitest-cucumber/internal/platform`: what a plugin built on this one uses in a page Vitest
// doesn't run (`@lotun/storybook-cucumber`'s preview; its version the plugin's own, so this entry
// has no semver of its own and changes with the plugin): a host's feature runner
// (`./featureRunner.ts`: the support code loaded and the runtime made as in every host, BeforeAll
// and AfterAll once, a scenario by its line, each run's outcome), a thrown value as the plugin
// shows it (`shownFailure`), a run's failures as the one error its host throws (`thrownFor`), an
// error's parts as the plugin names them (`headerOf`: what the preview's console says of it), the
// plugin's errors, the limits of a run, of Vitest's settings (`createLimits`), a built-in parameter
// type as a host defines it again (the Storybook placeholders; safe in Node too: the addon's main
// shares them), `createExtension` (the root's: the addon's extension, `storybook`), and the runtime's
// types of what a host wraps a step's code in (`Around`, `ScenarioInfo`: the addon's `around`). Imported
// by name, it reaches the very modules the plugin's own feature modules import by path (one copy
// of each in a page: the support code's recording). Vitest-free (ESLint's rule for
// `src/worker/`): a page with Vitest uses `/internal/worker` too (`../internal.ts`).
export {
  builtInParameterType,
  type Around,
  type DefinitionLocation,
  type HostParameterType,
  type ScenarioInfo,
} from "@lotun/cucumber-runtime";
export type { Feature } from "../../types/feature.ts";
export { pluginError } from "../../utils/errors.ts";
export { headerOf, isError, messageOf, nameOf } from "../../utils/errorTree.ts";
export { thrownFor, type Failure } from "../errors/serializedErrors.ts";
export { shownFailure } from "../scenario/outcome.ts";
export { createExtension } from "../support/defineSupport.ts";
export { createFeatureRunner } from "./featureRunner.ts";
export type { FeatureRun, Host } from "./host.ts";
export { createLimits, type VitestTimeouts } from "./limits.ts";
export type { Locate } from "./locate.ts";
export { stackLocate } from "./stackLocate.ts";
