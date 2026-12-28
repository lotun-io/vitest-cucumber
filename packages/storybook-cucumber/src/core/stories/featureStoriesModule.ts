// Storybook: a feature file's module in story tests, written into the feature file's own text as the
// plugin's own feature module is (`@lotun/vitest-cucumber/internal/core`'s `treeCalls`): on the
// feature's line, its stories (`./featureStories.ts`, on one line) made on its story tests
// (`./featureRuntimeModule.ts`' `inStoryTests`), then each suite and test a call on its Gherkin
// line. Vitest so has every place without the module's map too: its page applies a `file:line` filter
// before it reads the map (`docs/content/developers/issues.mdx` 32). Main only.
import {
  type Feature,
  type FeatureSuite,
  importSupportCode,
  parsedJson,
  stringify,
  treeCalls,
} from "@lotun/vitest-cucumber/internal/core";
import { inStoryTests } from "./featureRuntimeModule.ts";
import { metaName } from "./featureStories.ts";
import type { StorybookPlan } from "./storybookPlans.ts";

/**
 * The module of feature file `file` (`content`, its text; `tree`, its tests; `stories`, its stories),
 * a scenario's test skipped unless Storybook's tag filter takes its story (`isTested`):
 *
 *   <its stories> describe("Feature: Cart", () => {
 *   storyTest("Adding an item", { tags: ["@smoke"], skip: false }, { line: 2, story: _Adding_an_item, … });
 */
export const storiesModule = ({
  file,
  content,
  tree,
  feature,
  supportFiles,
  stories,
  isTested,
}: {
  file: string;
  content: string;
  tree: FeatureSuite;
  feature: Feature;
  supportFiles: readonly string[];
  stories: StorybookPlan["stories"];
  isTested: (tags: readonly string[]) => boolean;
}) => {
  const code = treeCalls({
    content,
    tree,
    prelude: inStoryTests(stories.code, {
      feature: parsedJson(feature),
      importSupport: importSupportCode(supportFiles),
    }).replaceAll("\n", " "),
    calls: {
      describe: ({ name }) => `describe(${stringify(name)}, () => {`,
      test: ({ name, tags, line }) => {
        const story = stories.byLine.get(line);
        if (!story) {
          throw new Error(
            `no story for the scenario at ${file}:${String(line)}`,
          );
        }
        const { exportName, id, unmounted } = story;
        return `storyTest(${stringify(name)}, { tags: ${stringify(tags)}, skip: ${String(!isTested(story.tags))} }, { line: ${String(line)}, exportName: ${stringify(exportName)}, story: ${exportName}, meta: ${metaName}, storyId: ${stringify(id)}, unmounted: ${String(unmounted)} });`;
      },
    },
  });
  return {
    code: code.toString(),
    map: code.generateMap({ source: file, includeContent: true }),
  };
};
