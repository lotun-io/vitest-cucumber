import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { files } from "./_meta.ts";

export default testCase({
  name: "vitest list names a feature file that can't be parsed, as failed",
  command: "vitest list",
  files: {
    ...files,
    "features/broken.feature": `
Feature: Broken

  Scenario: Half
    Then a step passes
    oops
`,
  },
  expect: [
    expect.vitest(
      expect.fileError(
        "features/broken.feature",
        /^No test suite found in file .*broken\.feature$/,
      ),
    ),
  ],
});
