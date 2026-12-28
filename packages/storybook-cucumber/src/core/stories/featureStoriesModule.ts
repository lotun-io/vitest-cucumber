// Storybook: the code of a feature file's stories module in story tests, the feature's test module
// too: its stories (`./featureStories.ts`: its stories file's meta, a story per scenario; its import
// of the feature its story tests' runtime, `./featureRuntimeModule.ts`' `inStoryTests`), then its
// test tree as calls, written from the feature file's own text as the plugin's own feature module
// is (`@lotun/vitest-cucumber/internal/core`'s `treeCalls`). A feature that can't be made fails as the
// plugin's own module does (its error made again where it runs), then its own story alone, hidden
// (`failingStoriesModule`). Main only.
import type {
  Feature,
  FeatureSuite,
} from "@lotun/vitest-cucumber/internal/core";
import {
  importSupportCode,
  parsedJson,
  stringify,
  treeCalls,
} from "@lotun/vitest-cucumber/internal/core";
import { inStoryTests } from "./featureRuntimeModule.ts";
import { brokenFeatureStories } from "./featureStories.ts";

/**
 * The code of feature file `file`'s stories module in story tests (`content`, its text; `tree`, its
 * tests, their tags their stories'; `stories`, its stories module's code; `exports`, each test's
 * story's export by its Gherkin line), its feature's tests as the feature's text gives them:
 *
 *   <its stories module: its stories file's meta, a story per scenario, its runtime made first>
 *   const { describe, storyTest } = __storybookCucumberFeatureModule.storyTests({ feature, importSupport });
 *   describe("Cart", { line: 1, column: 1 }, () => {
 *   storyTest("Adding an item", { tags: ["@smoke"] }, { line: 2, column: 3 }, "AddingAnItem");
 *   … });
 *
 * `storyTests` gives the page the feature (the plugin's `Feature`: the root, its Gherkin, the
 * run's options) and its support code to load (the support files' import written here, in the
 * test file's own module: whoever follows a test file's imports finds them), and gives back the
 * calls (`../../worker/vitest/tests.ts`): a suite's `describe`, a scenario's `storyTest`, whose
 * test is the addon's story test of the story it names (the addon's transform, which runs next,
 * declares one per story after these). Its map gives each call its Gherkin line and column:
 * where Vitest places every suite and test as it lists them without running (`vitest list`). Each
 * call also carries that place, for a run: Vitest's page applies a `file:line` filter to where a
 * call is in the module it was served, before the map is read, and the addon prints the module
 * again, its lines its own (`docs/content/developers/issues.mdx` 32).
 */
export const storiesModule = ({
  file,
  content,
  tree,
  feature,
  supportFiles,
  stories,
  exports,
}: {
  file: string;
  content: string;
  tree: FeatureSuite;
  feature: Feature;
  supportFiles: readonly string[];
  stories: string;
  exports: ReadonlyMap<number, string>;
}) => {
  const place = ({ line, column }: { line: number; column: number }) =>
    `{ line: ${String(line)}, column: ${String(column)} }`;
  const code = treeCalls({
    content,
    tree,
    calls: {
      describe: (suite) =>
        `describe(${stringify(suite.name)}, ${place(suite)}, () => {`,
      test: (test) =>
        `storyTest(${stringify(test.name)}, { tags: ${stringify(test.tags)} }, ${place(test)}, ${stringify(exports.get(test.line) ?? null)});`,
    },
  });
  code.prepend(
    [
      inStoryTests(stories),
      `const { describe, storyTest } = __storybookCucumberFeatureModule.storyTests({ feature: ${parsedJson(feature)}, importSupport: ${importSupportCode(supportFiles)} });`,
      "",
    ].join("\n"),
  );
  return {
    code: code.toString(),
    map: code.generateMap({ source: file, includeContent: true }),
  };
};

/**
 * A feature that can't be made, in story tests: the plugin's failing module (`code`: a suite whose
 * body throws the error, so its file fails with it and no tests), then the feature's own story
 * alone, hidden (`brokenFeatureStories`: the addon's transform reads the module as CSF, and its
 * index has that story, so a docs page attached to the feature still finds it).
 */
export const failingStoriesModule = (code: string) =>
  [code, brokenFeatureStories].join("\n");
