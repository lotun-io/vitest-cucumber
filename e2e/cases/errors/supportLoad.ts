import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, feature, steps } from "./_meta.ts";

export default testCase({
  name: "a support file's error as it loads has its own frames, none of the feature module's",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/steps/broken.ts": `
throw new Error("broken support");
`,
    "features/errors.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.fileError("features/errors.feature", "broken support"),
      expect.output(/❯ (?:module code )?features\/steps\/broken\.ts:1:\d+\n/),
      expect.outputWithout("importSupport"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-errors--failing": {
          status: "failed",
          steps: [],
          error: "broken support",
        },
      }),
      expect.storyConsole(
        "empty-feature-errors--failing",
        `
▼ Scenario: Failing
  Error: broken support
Error: broken support
`,
      ),
    ),
  ],
});
