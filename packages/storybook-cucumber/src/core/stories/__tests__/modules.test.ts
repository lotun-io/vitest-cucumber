import { DecodedMap, getOriginalPosition } from "@vitest/utils/source-map";
import { expect, test } from "vitest";
import { ownModule } from "../../utils/ownModule.ts";
import {
  featureImport,
  inPreview,
  inStoryTests,
} from "../featureRuntimeModule.ts";
import {
  failingStoriesModule,
  storiesModule,
} from "../featureStoriesModule.ts";

/** A stories module's own code: its import of the feature, then the rest. */
const storiesCode = [
  `import __storybookCucumberFeature from "${featureImport}";`,
  "the code",
].join("\n");

/** A stories module's runtime in story tests, in place of its import of the feature. */
const runtime = [
  'import * as __storybookCucumberTestUtils from "@storybook/addon-vitest/internal/test-utils";',
  `import { storyTestsModule as __storybookCucumberStoryTestsModule } from ${JSON.stringify(ownModule("worker/vitest/tests"))};`,
  "const __storybookCucumberFeatureModule = __storybookCucumberStoryTestsModule(__storybookCucumberTestUtils);",
  "const __storybookCucumberFeature = __storybookCucumberFeatureModule.feature;",
];

test("a stories module in story tests: its stories' code, its runtime made first, then the feature's tests as calls, each at its Gherkin line by its map; a broken feature's: the plugin's failing module, then its own story alone, hidden", () => {
  const file = "/p/a.feature";
  const feature = {
    cwd: "/p",
    uri: "a.feature",
    gherkin: { document: { comments: [] }, pickles: [] },
    options: {
      dryRun: false,
      strict: true,
      worldParameters: {},
      compatibility: [],
    },
  };
  const { code, map } = storiesModule({
    file,
    content:
      "Feature: A\n\n  @smoke @tag(!dev)\n  Scenario: One\n    Given a step\n",
    // The plan's Vitest tags: `!dev` is its story's (Storybook's own), not its test's.
    tree: {
      name: "A",
      keyword: "Feature",
      line: 1,
      column: 1,
      children: [
        {
          name: "One",
          keyword: "Scenario",
          line: 4,
          column: 3,
          tags: ["@smoke"],
        },
      ],
    },
    feature,
    supportFiles: ["/p/steps.ts"],
    stories: storiesCode,
    exports: new Map([[4, "One"]]),
  });
  expect(code).toBe(
    [
      ...runtime,
      "the code",
      `const { describe, storyTest } = __storybookCucumberFeatureModule.storyTests({ feature: JSON.parse(${JSON.stringify(JSON.stringify(feature))}), importSupport: async (loading) => { loading?.("/p/steps.ts"); await import("/p/steps.ts"); } });`,
      'describe("A", { line: 1, column: 1 }, () => {',
      "",
      "",
      'storyTest("One", { tags: ["@smoke"] }, { line: 4, column: 3 }, "One"); });',
      "",
      "",
    ].join("\n"),
  );
  const decoded = new DecodedMap(JSON.parse(map.toString()), file);
  // The feature's suite (the module's line 7) and its scenario's test (line 10), at their keywords.
  expect(getOriginalPosition(decoded, { line: 7, column: 0 })).toMatchObject({
    line: 1,
    column: 0,
  });
  expect(getOriginalPosition(decoded, { line: 10, column: 0 })).toMatchObject({
    line: 4,
    column: 2,
  });
  // The stories' code: no mapping.
  expect(getOriginalPosition(decoded, { line: 1, column: 0 })).toBeNull();
  expect(failingStoriesModule("the failing suite")).toBe(
    [
      "the failing suite",
      'export default { tags: ["!dev","!test","!autodocs","!manifest"] };',
      "export const __storybookCucumberBrokenFeature = {};",
    ].join("\n"),
  );
});

test("a stories module's runtime in story tests: its import of the feature replaced, the addon's test utilities imported as the project resolves them", () => {
  expect(inStoryTests(storiesCode)).toBe([...runtime, "the code"].join("\n"));
});

test("a stories module in Storybook's preview: its import of the feature replaced by the feature itself, made as the module loads", () => {
  const code = [
    "import * as __storybookCucumberStories from './Login.stories';",
    `import __storybookCucumberFeature from "${featureImport}";`,
    "export const _Log_in = {};",
  ].join("\n");
  const feature = { uri: "a.feature" };
  expect(inPreview(code, feature)).toBe(
    [
      "import * as __storybookCucumberStories from './Login.stories';",
      `import { previewFeature as __storybookCucumberPreviewFeature } from ${JSON.stringify(ownModule("worker/preview/feature"))};`,
      `const __storybookCucumberFeature = __storybookCucumberPreviewFeature(JSON.parse(${JSON.stringify(JSON.stringify(feature))}));`,
      "export const _Log_in = {};",
    ].join("\n"),
  );
});

test("the feature's text as it is in its module: `$` patterns are text (`$$`, `$&`, `` $` ``, `$'`)", () => {
  const code = [
    `import __storybookCucumberFeature from "${featureImport}";`,
    "export const _Log_in = {};",
  ].join("\n");
  const feature = { step: "I pay $$10 for $& and $` and $'" };
  expect(inPreview(code, feature)).toContain(
    `const __storybookCucumberFeature = __storybookCucumberPreviewFeature(JSON.parse(${JSON.stringify(JSON.stringify(feature))}));\nexport const _Log_in = {};`,
  );
});
