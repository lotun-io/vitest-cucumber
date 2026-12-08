// `@lotun/vitest-cucumber/internal/platform`: what a plugin built on this one uses in a page Vitest
// doesn't run (`@lotun/storybook-cucumber`'s preview; its version the plugin's own, so this entry
// has no semver of its own and changes with the plugin): a host's runtime, made the same in every
// host (`./loadRuntime.ts`), a scenario's outcome, a thrown value as the plugin shows it
// (`shownFailure`) and the plugin's errors. Imported by name, it
// reaches the very modules the plugin's own feature modules import by path (one copy of each in a
// page: the support code's recording). Vitest-free (ESLint's rule for `src/worker/`): a page with
// Vitest uses `/internal/worker` too (`../internal.ts`).
export type { DefinitionLocation } from "@lotun/cucumber-runtime";
export type { Feature } from "../../types/feature.ts";
export { pluginError } from "../../utils/errors.ts";
export { thrownFor, type Failure } from "../errors/serializedErrors.ts";
export { outcomeOf, shownFailure } from "../scenario/outcome.ts";
export type { FeatureRun, Host } from "./host.ts";
export {
  loadRuntime,
  throwFailure,
  type FeatureSource,
  type LoadedRuntime,
} from "./loadRuntime.ts";
export type { Locate } from "./locate.ts";
export { stackLocate } from "./stackLocate.ts";
