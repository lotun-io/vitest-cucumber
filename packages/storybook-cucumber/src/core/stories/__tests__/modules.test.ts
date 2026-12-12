import { DecodedMap, getOriginalPosition } from "@vitest/utils/source-map";
import { expect, test } from "vitest";
import { ownModule } from "../../utils/ownModule.ts";
import {
  featureModule,
  featureModuleOf,
  isFeatureModule,
  storyTestsModuleId,
} from "../featureRuntimeModule.ts";
import {
  failingStoriesModule,
  storiesModule,
} from "../featureStoriesModule.ts";

test("a stories module in story tests: its stories' code, then the feature's tests as calls, each at its Gherkin line by its map; a broken feature's: the plugin's failing module, then its own story alone, hidden", () => {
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
      line: 1,
      column: 1,
      children: [{ name: "One", line: 4, column: 3, tags: ["@smoke"] }],
    },
    feature,
    supportFiles: ["/p/steps.ts"],
    stories: "the code",
  });
  expect(code).toBe(
    [
      "the code",
      `import { storyTests as __cucumberStoryTests } from "virtual:storybook-cucumber-feature?file=/p/a.feature";`,
      `const { describe, storyTest } = __cucumberStoryTests({ feature: ${JSON.stringify(feature)}, importSupport: async () => { await import("/p/steps.ts"); } });`,
      'describe("A", { line: 1, column: 1 }, () => {',
      "",
      "",
      'storyTest("One", { tags: ["@smoke"] }, { line: 4, column: 3 }); });',
      "",
      "",
    ].join("\n"),
  );
  const decoded = new DecodedMap(JSON.parse(map.toString()), file);
  // The feature's suite (the module's line 4) and its scenario's test (line 7), at their keywords.
  expect(getOriginalPosition(decoded, { line: 4, column: 0 })).toMatchObject({
    line: 1,
    column: 0,
  });
  expect(getOriginalPosition(decoded, { line: 7, column: 0 })).toMatchObject({
    line: 4,
    column: 2,
  });
  // The stories' code: no mapping.
  expect(getOriginalPosition(decoded, { line: 1, column: 0 })).toBeNull();
  expect(failingStoriesModule("the failing suite")).toBe(
    [
      "the failing suite",
      'export default { tags: ["!dev","!test","!autodocs","!manifest"] };',
      "export const __vitestCucumberFeature = {};",
    ].join("\n"),
  );
});

test("a feature module: one per feature file, a virtual module, the addon's test utilities its stories module's import of them; its code the same for every feature", () => {
  const testUtils = "@storybook/addon-vitest/internal/test-utils";
  const own = featureModuleOf("/p/a.feature");
  expect(own).toBe("virtual:storybook-cucumber-feature?file=/p/a.feature");
  expect(storyTestsModuleId(own, "/p/a.feature")).toBe(`\0${own}`);
  expect(storyTestsModuleId(testUtils, "/p/a.feature")).toBe(`\0${own}`);
  // The feature module's own import of them: the addon's.
  expect(storyTestsModuleId(testUtils, `\0${own}`)).toBeUndefined();
  expect(storyTestsModuleId(testUtils, "/p/Button.stories.ts")).toBeUndefined();
  expect(isFeatureModule(`\0${own}`)).toBe(true);
  expect(isFeatureModule("/p/a.feature")).toBe(false);
  expect(featureModule()).toBe(
    [
      "import {",
      "  testStory as addonTestStory,",
      "  convertToFilePath as addonConvertToFilePath,",
      `} from "${testUtils}";`,
      `import { storyTestsModule } from ${JSON.stringify(ownModule("worker/vitest/tests"))};`,
      "export const { testStory, storyTests, convertToFilePath, vitest, feature } = storyTestsModule({",
      "  testStory: addonTestStory,",
      "  convertToFilePath: addonConvertToFilePath,",
      "});",
      "export default feature;",
    ].join("\n"),
  );
});
