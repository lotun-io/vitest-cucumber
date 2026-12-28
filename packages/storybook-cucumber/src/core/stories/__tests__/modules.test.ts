import { DecodedMap, getOriginalPosition } from "@vitest/utils/source-map";
import { expect, test } from "vitest";
import { ownModule } from "../../utils/ownModule.ts";
import {
  featureImport,
  inPreview,
  inStoryTests,
} from "../featureRuntimeModule.ts";
import { storiesModule } from "../featureStoriesModule.ts";

/** A stories module's own code: its import of the feature, then the rest. */
const storiesCode = [
  `import __storybookCucumberFeature from "${featureImport}";`,
  "the code",
].join("\n");

/** A stories module's runtime in story tests, in place of its import of the feature. */
const runtimeOf = (feature: string, importSupport: string) => [
  'import { testStory as __storybookCucumberTestStory } from "@storybook/addon-vitest/internal/test-utils";',
  `import { storyTests as __storybookCucumberStoryTests } from ${JSON.stringify(ownModule("worker/vitest/tests"))};`,
  `const { feature: __storybookCucumberFeature, describe, storyTest } = __storybookCucumberStoryTests({ testStory: __storybookCucumberTestStory, feature: ${feature}, importSupport: ${importSupport} });`,
];

test("a stories module in story tests: its stories' code on the feature's own line, then its tests as calls, each on its Gherkin line; one the tag filter leaves out skipped", () => {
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
  const scenario = (name: string, line: number, tags: string[]) => ({
    name,
    keyword: "Scenario",
    line,
    column: 3,
    tags,
  });
  const { code, map } = storiesModule({
    file,
    content:
      "Feature: A\n\n  @smoke\n  Scenario: One\n    Given a step\n\n  Scenario: Two\n    Given a step\n",
    tree: {
      name: "A",
      keyword: "Feature",
      line: 1,
      column: 1,
      children: [scenario("One", 4, ["@smoke"]), scenario("Two", 7, [])],
    },
    feature,
    supportFiles: ["/p/steps.ts"],
    stories: {
      code: storiesCode,
      title: "T/Feature: A",
      titles: {},
      storiesFileId: "t",
      byLine: new Map([
        [
          4,
          {
            exportName: "_One",
            id: "t--one",
            unmounted: false,
            tags: ["test", "@smoke"],
          },
        ],
        [
          7,
          { exportName: "_Two", id: "t--two", unmounted: true, tags: ["test"] },
        ],
      ]),
    },
    isTested: (tags) => tags.includes("@smoke"),
  });
  const lines = code.split("\n");
  expect(lines[0]).toBe(
    [
      ...runtimeOf(
        `JSON.parse(${JSON.stringify(JSON.stringify(feature))})`,
        'async (loading) => { loading?.("/p/steps.ts"); await import("/p/steps.ts"); }',
      ),
      "the code",
      'describe("A", () => {',
    ].join(" "),
  );
  expect(lines[3]?.trim()).toBe(
    'storyTest("One", { tags: ["@smoke"], skip: false }, { line: 4, exportName: "_One", story: _One, meta: __storybookCucumberMeta, storyId: "t--one", unmounted: false });',
  );
  expect(lines[6]?.trim()).toBe(
    'storyTest("Two", { tags: [], skip: true }, { line: 7, exportName: "_Two", story: _Two, meta: __storybookCucumberMeta, storyId: "t--two", unmounted: true }); });',
  );
  // Each call at its keyword, by the map too.
  const decoded = new DecodedMap(JSON.parse(map.toString()), file);
  for (const [line, call] of [
    [1, "describe("],
    [4, "storyTest("],
    [7, "storyTest("],
  ] as const) {
    const column = lines[line - 1]?.indexOf(call) ?? -1;
    expect(getOriginalPosition(decoded, { line, column })).toMatchObject({
      line,
      column: line === 1 ? 0 : 2,
    });
  }
});

test("a stories module's runtime in story tests: its import of the feature replaced, the addon's test utilities imported as the project resolves them", () => {
  expect(
    inStoryTests(storiesCode, { feature: "FEATURE", importSupport: "IMPORT" }),
  ).toBe([...runtimeOf("FEATURE", "IMPORT"), "the code"].join("\n"));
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
