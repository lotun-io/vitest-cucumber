import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { flakyTagElsewhere } from "../configs.ts";
import { logModule, steps, support } from "./_meta.ts";

/** A feature file whose tagged scenario passes on its second attempt. */
const feature = (name: string) => `
Feature: ${name}

  @flaky
  Scenario: Tagged
    Given "${name}" passes on attempt 2
`;

/** A test file, its test tagged alike. */
const testFile = (name: string) => `
import { test } from "vitest";

let attempts = 0;

test("${name}", { tags: ["@flaky"] }, () => {
  attempts += 1;
  if (attempts < 2) {
    throw new Error("${name}: attempt 1 failed");
  }
});
`;

export default testCase({
  name: "a Gherkin tag another project defines has its definition, whichever project is first; a project without the plugin too",
  // Its projects are its config's own, in node.
  modes: ["node"],
  config: flakyTagElsewhere,
  files: {
    "features/support/api.ts": support,
    "features/steps/attempts.ts": steps,
    "features/support/log.ts": logModule,
    "features/before/before.feature": feature("Before"),
    "features/after/after.feature": feature("After"),
    "specs/plain.test.ts": testFile("plain"),
    "specs/defining.test.ts": testFile("defining"),
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Before > Tagged": "passed",
        "After > Tagged": "passed",
        plain: "passed",
        defining: "passed",
      }),
    ),
  ],
});
