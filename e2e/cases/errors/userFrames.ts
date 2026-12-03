import { testCase } from "../../utils/cases.ts";
import { output, outputWithout, tests } from "../../utils/expect/index.ts";
import { feature, steps } from "./_meta.ts";

export default testCase({
  name: "a step's error has the user's frames, none of the plugin's or its runtime's",
  files: {
    "features/steps/steps.ts": steps,
    "features/errors.feature": feature,
  },
  expect: [
    tests({
      "Errors > Failing": { state: "failed", error: "expected 2 to be 3" },
    }),
    output("features/steps/steps.ts:7:13"),
    outputWithout("cucumber-runtime/"),
    outputWithout("src/worker/"),
  ],
});
