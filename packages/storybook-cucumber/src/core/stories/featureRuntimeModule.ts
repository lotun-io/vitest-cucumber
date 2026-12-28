// A feature file's runtime, written into its stories module (`./featureStories.ts`), whose import
// of the feature (`featureImport`, which nothing resolves: Storybook's index only reads it) each
// mode replaces with its own: in story tests the feature's story tests (`inStoryTests`); in
// Storybook's own preview the feature itself, given to the preview's runtime (`inPreview`). Either way
// one module a feature file, no module of its own: a save is one hot update. Main only.
import { parsedJson, stringify } from "@lotun/vitest-cucumber/internal/core";
import { ownModule } from "../utils/ownModule.ts";

/** A stories module's import of its feature, as Storybook indexes it, replaced in every mode. */
export const featureImport = "@lotun/storybook-cucumber/feature";

/** The stories module's line importing `featureImport`. */
const featureImportLine = /^import __storybookCucumberFeature from .*;$/m;

/**
 * `code` with its feature's import replaced by `text`, as it is: a function's result, which
 * `replace` reads no `$` pattern in (the feature's own text has them: a step's `$$10`, `$'`).
 */
const replaced = (code: string, text: string) =>
  code.replace(featureImportLine, () => text);

/** The Vitest addon's module of `testStory`: resolved from the project, not from the addon. */
const testUtils = "@storybook/addon-vitest/internal/test-utils";

/**
 * Stories module `code` in story tests: its feature's import replaced by its story tests
 * (`../../worker/vitest/tests.ts`' `storyTests`), given `source` (the code of the feature and of its
 * support code's import): its stories' helpers, and the calls its tests are declared with
 * (`describe`, `storyTest`).
 */
export const inStoryTests = (
  code: string,
  { feature, importSupport }: { feature: string; importSupport: string },
) =>
  replaced(
    code,
    [
      `import { testStory as __storybookCucumberTestStory } from ${stringify(testUtils)};`,
      `import { storyTests as __storybookCucumberStoryTests } from ${stringify(ownModule("worker/vitest/tests"))};`,
      `const { feature: __storybookCucumberFeature, describe, storyTest } = __storybookCucumberStoryTests({ testStory: __storybookCucumberTestStory, feature: ${feature}, importSupport: ${importSupport} });`,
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
