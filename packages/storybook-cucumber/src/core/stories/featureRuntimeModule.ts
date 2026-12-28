// A feature file's runtime, written into its stories module (`./featureStories.ts`), whose import
// of the feature (`featureImport`, which nothing resolves: Storybook's index only reads it) each
// mode replaces with its own: in story tests the module's own story tests' runtime, made of the
// addon's test utilities as the project resolves them (`inStoryTests`: `cucumberTests`'s
// `testStory` and the rest, `../../worker/vitest/tests.ts`, which the addon's generated code is
// given after it, `../vitest/vitestImport.ts`); in Storybook's own preview the feature itself,
// given to the preview's runtime (`inPreview`). Either way one module a feature file, no module of
// its own: a save is one hot update. Main only.
import { parsedJson, stringify } from "@lotun/vitest-cucumber/internal/core";
import { ownModule } from "../utils/ownModule.ts";

/** A stories module's import of its feature, as Storybook indexes it, replaced in every mode. */
export const featureImport = "@lotun/storybook-cucumber/feature";

/** The stories module's line importing `featureImport`. */
const featureImportLine = /^import __storybookCucumberFeature from .*;$/m;

/** The addon's module of `testStory` and `convertToFilePath`. */
export const testUtils = "@storybook/addon-vitest/internal/test-utils";

/**
 * The last line of a stories module's runtime in story tests, after which the addon's generated
 * code is given its imports (`../vitest/vitestImport.ts`).
 */
export const runtimeLine =
  "const __storybookCucumberFeature = __storybookCucumberFeatureModule.feature;";

/**
 * `code` with its feature's import replaced by `text`, as it is: a function's result, which
 * `replace` reads no `$` pattern in (the feature's own text has them: a step's `$$10`, `$'`).
 */
const replaced = (code: string, text: string) =>
  code.replace(featureImportLine, () => text);

/**
 * Stories module `code` in story tests: its feature's import replaced by its story tests' runtime
 * (`__storybookCucumberFeatureModule`: the feature's `storyTests`, the addon's code's `testStory`,
 * `convertToFilePath` and `vitest`; `__storybookCucumberFeature`, its `storyOf`, `metaOf` and `play`), made
 * of the addon's test utilities, imported here: they resolve from the project, not from the addon.
 */
export const inStoryTests = (code: string) =>
  replaced(
    code,
    [
      `import * as __storybookCucumberTestUtils from ${stringify(testUtils)};`,
      `import { storyTestsModule as __storybookCucumberStoryTestsModule } from ${stringify(ownModule("worker/vitest/tests"))};`,
      "const __storybookCucumberFeatureModule = __storybookCucumberStoryTestsModule(__storybookCucumberTestUtils);",
      runtimeLine,
    ].join("\n"),
  );

/**
 * Stories module `code` in Storybook's own preview: its feature's import replaced by the feature
 * itself (`feature`, its Gherkin and the run's options, as plain data) given to the preview's
 * runtime (`../../worker/preview/feature.ts`), which gives back its stories' helpers.
 */
export const inPreview = (code: string, feature: unknown) =>
  replaced(
    code,
    [
      `import { previewFeature as __storybookCucumberPreviewFeature } from ${stringify(ownModule("worker/preview/feature"))};`,
      `const __storybookCucumberFeature = __storybookCucumberPreviewFeature(${parsedJson(feature)});`,
    ].join("\n"),
  );
