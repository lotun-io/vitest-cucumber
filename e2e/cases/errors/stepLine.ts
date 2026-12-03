import { testCase } from "../../utils/cases.ts";
import { output } from "../../utils/expect/index.ts";
import { feature, steps } from "./_meta.ts";

export default testCase({
  name: "a step's error starts at the step's line, its code frame the Gherkin's, then its definition's",
  files: {
    "features/steps/steps.ts": steps,
    "features/errors.feature": feature,
  },
  expect: [
    output(
      /❯ features\/errors\.feature:4:5\n(?: +\d*\|.*\n)*? +4\| +Given a step that fails\n(?: +\d*\|.*\n)+ ❯ .*features\/steps\/steps\.ts:7:13\n/,
    ),
  ],
});
