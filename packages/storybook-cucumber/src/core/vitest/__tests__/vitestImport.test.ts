import { describe, expect, test } from "vitest";
import { vitestFromFeature } from "../vitestImport.ts";

const testUtils = "@storybook/addon-vitest/internal/test-utils";
const runtimeLine =
  "const __storybookCucumberFeature = __storybookCucumberFeatureModule.feature;";

/** A stories module's runtime, as the module makes it (`inStoryTests`). */
const runtime = [
  `import * as __storybookCucumberTestUtils from "${testUtils}";`,
  "const __storybookCucumberFeatureModule = make(__storybookCucumberTestUtils);",
  runtimeLine,
];

/** The addon's output for a stories module, as its transform generates it: its imports first. */
const generated = [
  `import { test as _test, expect as _expect } from "vitest";`,
  `import { testStory as _testStory, convertToFilePath } from "${testUtils}";`,
  `import { vi } from "vitest";`,
  ...runtime,
  "export const _Log_in = {};",
  `_test("Log in", _testStory({ exportName: "LogIn" }));`,
].join("\n");

describe("a feature's stories module after the addon's transform: the addon's imports taken from the module's runtime, its code below the feature's lines", () => {
  test("the addon's Vitest import (with `test`) and its test utilities destructured from the runtime after its last line, into the addon's names; another Vitest import as it is; as many empty lines before the code as the feature has", () => {
    const result = vitestFromFeature({
      code: generated,
      file: "/p/Login.feature",
      testUtils,
      runtimeLine,
      lines: 3,
    });
    expect(result.code).toBe(
      [
        "",
        "",
        "",
        "",
        "",
        `import { vi } from "vitest";`,
        ...runtime,
        "const { test: _test, expect: _expect } = __storybookCucumberFeatureModule.vitest;",
        "const { testStory: _testStory, convertToFilePath } = __storybookCucumberFeatureModule;",
        "export const _Log_in = {};",
        `_test("Log in", _testStory({ exportName: "LogIn" }));`,
      ].join("\n"),
    );
    expect(result.map.sources).toEqual(["/p/Login.feature"]);
  });

  test("no story tests (no import of the test utilities: every story left out by its tags): the addon's skipped suite dropped, its Vitest import the runtime's, below the feature's lines", () => {
    expect(
      vitestFromFeature({
        code: [
          `import { test as _test, describe as _describe } from "vitest";`,
          ...runtime,
          "export const _Log_in = {};",
          `_describe.skip("No valid tests found");`,
        ].join("\n"),
        file: "/p/Login.feature",
        testUtils,
        runtimeLine,
        lines: 2,
      }).code,
    ).toBe(
      [
        "",
        "",
        "",
        ...runtime,
        "const { test: _test, describe: _describe } = __storybookCucumberFeatureModule.vitest;",
        "export const _Log_in = {};",
        "",
      ].join("\n"),
    );
  });

  test("a feature that can't be made (no runtime, no story tests): its Vitest import as it is, the addon's skipped suite dropped", () => {
    expect(
      vitestFromFeature({
        code: [
          `import { test as _test, describe as _describe } from "vitest";`,
          "export default {};",
          `_describe.skip("No valid tests found");`,
        ].join("\n"),
        file: "/p/Login.feature",
        testUtils,
        runtimeLine,
        lines: 1,
      }).code,
    ).toBe(
      [
        "",
        `import { test as _test, describe as _describe } from "vitest";`,
        "export default {};",
        "",
      ].join("\n"),
    );
  });

  test("the feature's own text that reads as the addon's code (in its Gherkin, its title) is kept", () => {
    const texts = [
      "x.skip('No valid tests found');",
      `import { testStory } from '${testUtils}'`,
      "import { test, describe } from 'vitest'",
      '😀 _describe.skip("No valid tests found");',
    ];
    const own = [
      `const _meta = { title: ${JSON.stringify(texts.join(" "))} };`,
      "export default _meta;",
      `const feature = ${JSON.stringify({ steps: texts })};`,
    ];
    const edited = (code: string[]) =>
      vitestFromFeature({
        code: code.join("\n"),
        file: "/p/Login.feature",
        testUtils,
        runtimeLine,
        lines: 0,
      }).code;
    // Every story left out by its tags.
    expect(
      edited([
        `import { test as _test, describe as _describe } from "vitest";`,
        ...runtime,
        ...own,
        `_describe.skip("No valid tests found");`,
      ]),
    ).toBe(
      [
        "",
        ...runtime,
        "const { test: _test, describe: _describe } = __storybookCucumberFeatureModule.vitest;",
        ...own,
        "",
      ].join("\n"),
    );
    // Story tests.
    expect(
      edited([
        `import { test as _test, expect as _expect } from "vitest";`,
        `import { testStory as _testStory, convertToFilePath } from "${testUtils}";`,
        ...runtime,
        ...own,
      ]),
    ).toBe(
      [
        "",
        "",
        ...runtime,
        "const { test: _test, expect: _expect } = __storybookCucumberFeatureModule.vitest;",
        "const { testStory: _testStory, convertToFilePath } = __storybookCucumberFeatureModule;",
        ...own,
      ].join("\n"),
    );
  });

  test("story tests without `test` imported from Vitest, without `testStory` or without the module's runtime: the addon's output changed", () => {
    const error = (why: string) =>
      expect.objectContaining({
        message: `[@lotun/storybook-cucumber] Storybook's story tests aren't written as the addon expects, your Storybook may be newer than the addon supports (${why})`,
        stacks: [{ method: "", file: "/p/Login.feature", line: 1, column: 1 }],
      });
    expect(() =>
      vitestFromFeature({
        code: [`import { testStory } from "${testUtils}";`, ...runtime].join(
          "\n",
        ),
        file: "/p/Login.feature",
        testUtils,
        runtimeLine,
        lines: 1,
      }),
    ).toThrow(error('no `test` imported from "vitest"'));
    // Its import another, with no skipped suite: not a feature whose stories are all left out.
    expect(() =>
      vitestFromFeature({
        code: generated.replace("testStory as", "runStory as"),
        file: "/p/Login.feature",
        testUtils,
        runtimeLine,
        lines: 1,
      }),
    ).toThrow(error(`no \`testStory\` imported from "${testUtils}"`));
    expect(() =>
      vitestFromFeature({
        code: generated.replace(runtimeLine, ""),
        file: "/p/Login.feature",
        testUtils,
        runtimeLine,
        lines: 1,
      }),
    ).toThrow(error("the stories module's own code not kept"));
  });
});
