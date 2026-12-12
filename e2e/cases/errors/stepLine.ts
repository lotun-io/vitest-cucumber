import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, feature, steps } from "./_meta.ts";

export default testCase({
  name: "a step's error starts at the step's line, its code frame the Gherkin's, then its definition's",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/errors.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.output(
        /❯ features\/errors\.feature:4:5\n(?: +\d*\|.*\n)*? +4\| +Given a step that fails\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/steps\.ts:7:13\n/,
      ),
    ),
    expect.storybook.ui.build(
      expect.skipped("a static build's frames are its built assets'"),
    ),
    expect.storybook.ui.dev(
      expect.skipped(
        "an error's frames are Vitest's output, a story shows its message",
      ),
    ),
  ],
});
