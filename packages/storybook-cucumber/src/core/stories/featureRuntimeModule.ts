// A feature file's runtime in story tests: a module its stories module imports
// (`./featureStories.ts`, `./featureStoriesModule.ts`), which hands the addon's story tests to the
// plugin's runtime (`../../worker/vitest/tests.ts`); in Storybook's own preview, the feature to the
// preview's runtime (`previewFeatureModule`). The addon's generated code imports `test` from
// "vitest" and `testStory` and `convertToFilePath` from its test utilities; the stories module's
// import of the test utilities resolves to its feature module (`storyTestsModuleId`), which exports
// `cucumberTests`'s, its Vitest import is the feature module's `vitest` (Vitest's exports, but for
// `test`: `../vitest/vitestImport.ts`), its `storyTests` gives the stories module the calls its
// tests are declared with, and its default export the feature's `storyOf`, `metaOf` and `playAt`
// (`../../worker/feature.ts`). Main only.
import { isFeatureFile, stringify } from "@lotun/vitest-cucumber/internal/core";
import { ownModule } from "../utils/ownModule.ts";

/**
 * A feature module's import (a virtual module's, one per feature file: each browser module its own
 * collected tests), with its feature file's path as its `file` query (never a path of its own: the
 * plugin would take a `.feature` id for a feature file). Its id is the same with `\0` before it.
 * A named query, the path as it is: Vite writes its timestamp first (`?t=…&file=…`) and takes it
 * out again before the id is read, which Vite 6 and 7 do by a word boundary: before a value alone
 * (a path's `/` or `.`) they leave the `&`, and the id is another (`storybook dev`, a feature
 * saved). The path is read back as what follows the prefix, not by a URL's rules: Vite decodes a
 * request's address its own way (`decodeURI`), so a path written encoded doesn't come back as
 * written.
 */
const featureModulePrefix = "virtual:storybook-cucumber-feature?file=";

/** The addon's module of `testStory` and `convertToFilePath`. */
export const testUtils = "@storybook/addon-vitest/internal/test-utils";

/** The import of `feature`'s feature module. */
export const featureModuleOf = (feature: string) =>
  `${featureModulePrefix}${feature}`;

/**
 * The id of the module for `source` imported by `importer`: a feature module's import, its id; the
 * addon's test utilities imported by a feature file's stories module (its id the feature file's
 * own), its feature module (which imports the addon's real ones); else none.
 */
export const storyTestsModuleId = (
  source: string,
  importer: string | undefined,
) => {
  if (source.startsWith(featureModulePrefix)) {
    return `\0${source}`;
  }
  // Its importer a feature file (a virtual module's id, the feature module's, ends with one too).
  return source === testUtils &&
    importer &&
    !importer.startsWith("\0") &&
    isFeatureFile(importer)
    ? `\0${featureModuleOf(importer)}`
    : undefined;
};

/** Whether `id` is a feature module's. */
export const isFeatureModule = (id: string) =>
  id.startsWith(`\0${featureModulePrefix}`);

/** The id of a feature module's import `source` (the preview's: its own), if it's one. */
export const featureModuleIdOf = (source: string) =>
  source.startsWith(featureModulePrefix) ? `\0${source}` : undefined;

/** The feature file of feature module `id`. */
export const featureFileOfModule = (id: string) =>
  id.slice(`\0${featureModulePrefix}`.length);

/**
 * The code of a feature module in Storybook's own preview: its feature (`feature`, its Gherkin and
 * the run's options, as plain data) given to the preview's runtime (`../../worker/preview/feature.ts`),
 * which gives back its stories' helpers.
 */
export const previewFeatureModule = (feature: unknown) =>
  [
    `import { previewFeature } from ${stringify(ownModule("worker/preview/feature"))};`,
    `export default previewFeature(${stringify(feature)});`,
  ].join("\n");

/**
 * The code of a feature module in story tests: the same for every feature (what's the feature's is
 * its stories module's, as it calls `storyTests`), given the addon's test utilities (imported here:
 * they resolve from the project, not from the addon).
 */
export const featureModule = () =>
  [
    "import {",
    "  testStory as addonTestStory,",
    "  convertToFilePath as addonConvertToFilePath,",
    `} from ${stringify(testUtils)};`,
    `import { storyTestsModule } from ${stringify(ownModule("worker/vitest/tests"))};`,
    "export const { testStory, storyTests, convertToFilePath, vitest, feature } = storyTestsModule({",
    "  testStory: addonTestStory,",
    "  convertToFilePath: addonConvertToFilePath,",
    "});",
    "export default feature;",
  ].join("\n");
