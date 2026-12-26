import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { backtrace } from "../configs.ts";
import { expectModule, feature, steps } from "./_meta.ts";

export default testCase({
  name: "with backtrace, a step's error has every frame, the runtime's too",
  config: backtrace,
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/errors.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Errors > Failing": { state: "failed", error: "expected 2 to be 3" },
      }),
      expect.output("features/steps/steps.ts:7:13"),
      expect.output("cucumber-runtime/src/runner/code/userCode.ts"),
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
