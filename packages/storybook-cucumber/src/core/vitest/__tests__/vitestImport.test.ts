import { describe, expect, test } from "vitest";
import { vitestFromFeature } from "../vitestImport.ts";

const testUtils = "@storybook/addon-vitest/internal/test-utils";
const runtimeLine =
  "const __cucumberFeature = __cucumberFeatureModule.feature;";

/** A stories module's runtime, as the module makes it (`inStoryTests`). */
const runtime = [
  `import * as __cucumberTestUtils from "${testUtils}";`,
  "const __cucumberFeatureModule = make(__cucumberTestUtils);",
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
        "const { test: _test, expect: _expect } = __cucumberFeatureModule.vitest;",
        "const { testStory: _testStory, convertToFilePath } = __cucumberFeatureModule;",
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
        "const { test: _test, describe: _describe } = __cucumberFeatureModule.vitest;",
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

  test("story tests without `test` imported from Vitest, or without the module's runtime: the addon's output changed", () => {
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
