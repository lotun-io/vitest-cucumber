import { testCase } from "../../utils/cases.ts";
import { output, tests } from "../../utils/expect/index.ts";
import { backtrace } from "../configs.ts";
import { feature, steps } from "./_meta.ts";

export default testCase({
  name: "with backtrace, a step's error has every frame, the runtime's too",
  config: backtrace,
  files: {
    "features/steps/steps.ts": steps,
    "features/errors.feature": feature,
  },
  expect: [
    tests({
      "Errors > Failing": { state: "failed", error: "expected 2 to be 3" },
    }),
    output("features/steps/steps.ts:7:13"),
    output("cucumber-runtime/src/runner/userCode.ts"),
  ],
});
