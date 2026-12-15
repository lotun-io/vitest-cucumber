import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { withTestFiles } from "../configs.ts";
import { features } from "./_meta.ts";

export default testCase({
  name: "a test file imports a feature file as Vite imports any file, its text (`?raw`) or its URL (`?url`), the feature still running as its own test",
  config: withTestFiles,
  files: {
    ...features,
    "specs/featureText.test.ts": `
import { expect, test } from "vitest";
import text from "../features/a.feature?raw";
import url from "../features/a.feature?url";

test("its text", () => {
  expect(text).toContain("Feature: A");
  expect(text).toContain("Scenario: In features");
});

test("its URL", () => {
  expect(typeof url).toBe("string");
  expect(url).toMatch(/a\\.feature/);
});
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "A > In features": "passed",
        "its text": "passed",
        "its URL": "passed",
      }),
    ),
  ],
});
