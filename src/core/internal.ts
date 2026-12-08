// `@lotun/vitest-cucumber/internal/core`: what a plugin built on this one uses in main
// (`@lotun/storybook-cucumber`'s, for Storybook's story tests; its version the plugin's own, so this
// entry has no semver of its own and changes with the plugin). The plugin with an extension
// (`./plugin/extension.ts`), and what the extension writes its feature modules with; for a page
// Vitest doesn't run (Storybook's preview), what the plugin's page needs of Vite (its packages
// pre-bundled, itself never; its folder served) and of its dev server (a call located, an error
// printed). Main only.
export type {
  Feature,
  FeatureGherkin,
  FeatureSuite,
  FeatureTest,
} from "../types/feature.ts";
export type { CucumberOptions } from "../types/options.ts";
export { isPluginError, pluginError } from "../utils/errors.ts";
export {
  browserDependencies,
  browserExcluded,
} from "./browser/browserPackages.ts";
export { devServerLocate, type DevServer } from "./browser/devServerLocate.ts";
export { devServerPrinter } from "./browser/devServerPrinter.ts";
export { checkedPlan } from "./feature/featureModule.ts";
export { exampleName } from "./feature/featureTree.ts";
export { readTagsOf } from "./feature/gherkinTags.ts";
export type { Plan } from "./feature/plan.ts";
export {
  createFeaturePlans,
  type FeaturePlans,
  type FileChange,
} from "./feature/plans.ts";
export { treeCalls } from "./feature/treeCalls.ts";
export { createPlugin } from "./plugin/createPlugin.ts";
export type {
  ExtensionHooks,
  FeatureModuleSource,
  PluginCore,
  PluginExtension,
} from "./plugin/extension.ts";
export { frameFilterOf } from "./plugin/frames.ts";
export { configurationOf } from "./plugin/options.ts";
export { importSupportCode } from "./support/importSupportCode.ts";
export { ownRoot as pluginRoot } from "./utils/ownModule.ts";
