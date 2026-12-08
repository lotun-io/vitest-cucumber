import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { withTestFiles } from "../configs.ts";
import { features } from "./_meta.ts";

export default testCase({
  name: "a test file that isn't a feature file runs as Vitest's own, next to the feature files",
  config: withTestFiles,
  files: {
    ...features,
    "specs/sum.test.ts": `
import { expect, test } from "vitest";

test("adds", () => {
  expect(1 + 1).toBe(2);
});
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > In features": "passed", adds: "passed" }),
    ),
  ],
});
