// `@lotun/vitest-cucumber/internal/worker`: what a plugin built on this one uses in a page Vitest
// runs (`@lotun/storybook-cucumber`'s story tests; its version the plugin's own, so this entry has no
// semver of its own and changes with the plugin): browser mode's host and a feature's tests. Imported
// by name, it reaches the very modules the plugin's own feature modules import by path (one copy of
// each in a page: the support code's recording, the worker fixture), the plugin and its extension
// never pre-bundled. Named for its folder (`src/worker/`, as `/internal/core` for `src/core/`).
// Browser-safe (ESLint's browser rule), not Vitest-free: a page with no Vitest (Storybook's
// preview) uses `/internal/platform` alone (`./platform/internal.ts`).
export type { Feature } from "../types/feature.ts";
export { pluginError } from "../utils/errors.ts";
export { browserHost } from "./browser/host.ts";
export type { Host } from "./platform/host.ts";
export { featureRuntime, type ScenarioTestContext } from "./vitest/feature.ts";
