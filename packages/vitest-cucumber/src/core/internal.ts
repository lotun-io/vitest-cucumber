// `@lotun/vitest-cucumber/internal/core`: what a plugin built on this one uses in main
// (`@lotun/storybook-cucumber`'s, for Storybook's story tests; its version the plugin's own, so this
// entry has no semver of its own and changes with the plugin). The plugin with an extension
// (`./plugin/extension.ts`), and what the extension writes its feature modules with; for a page
// Vitest doesn't run (Storybook's preview), what the plugin's page needs of Vite (its packages
// pre-bundled, itself never; its folder served) and of its dev server (a call located); a parameter
// type registry as a host with its own types has it (the runtime's, to match steps as it will).
// And what the two must agree on, written once: what a feature file is (`isFeatureFile`, its
// pattern), a module id without its query (`withoutQuery`), JSON in a module's code (`stringify`,
// `parsedJson`), a value kept by its file's text (`fileCache`, for the plans' cache), an `import`
// glob's path changed (`withGlobPath`: a negated one stays one), its folder watched (`watchFolders`),
// which project's definition a tag has (`tagDefinitions`), which plugin runs a project (`markedApi`: the
// preview's plugin's mark, a `cucumber()` stepping aside for it; `isPlainInstance`: one that did). Main only.
export { createParameterTypeRegistry } from "@lotun/cucumber-runtime";
export type {
  Feature,
  FeatureGherkin,
  FeatureSuite,
  FeatureTest,
} from "../types/feature.ts";
export type { CucumberOptions } from "../types/options.ts";
export {
  errorList,
  isPluginError,
  placeError,
  pluginError,
  pluginErrors,
  type Position,
} from "../utils/errors.ts";
export { devServerLocate } from "./browser/devServerLocate.ts";
export { pagePackages } from "./browser/pagePackages.ts";
export { exampleName } from "./feature/featureTree.ts";
export { readTagsOf } from "./feature/gherkinTags.ts";
export {
  createFeaturePlans,
  type FeaturePlans,
  type FileChange,
} from "./feature/plans.ts";
export { treeCalls } from "./feature/treeCalls.ts";
export { createPlugin } from "./plugin/createPlugin.ts";
export type { PluginExtension } from "./plugin/extension.ts";
export { isPlainInstance, markedApi } from "./plugin/instances.ts";
export { tagDefinitions } from "./plugin/tags.ts";
export { importSupportCode } from "./support/importSupportCode.ts";
export { featureFilePattern, isFeatureFile } from "./utils/featureFile.ts";
export { fileCache } from "./utils/fileCache.ts";
export { watchFolders } from "./utils/foldersToWatch.ts";
export { withGlobPath } from "./utils/negatedGlob.ts";
export { parsedJson, stringify } from "./utils/stringify.ts";
export { withoutQuery } from "./utils/withoutQuery.ts";
