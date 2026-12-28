// The World's maker that never ends (`sb.world()`, made before each scenario's hooks): a hook's
// timeout, at `.world()`'s call (`packages/vitest-cucumber/src/worker/scenario/timeoutError.ts`). `.world()` on `defineSupport()`'s line: Safari has no
// frame of a function whose last act is a call, its place then `defineSupport()`'s
// (`packages/vitest-cucumber/src/worker/support/recording.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a World definition that times out is reported at .world()'s call",
  config: shortTimeout,
  files: {
    "features/support/support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport((sb) => sb.world(() => new Promise<object>(() => {})));

Given("a step", () => {});
`,
    "features/world.feature": `
Feature: World

  Scenario: A scenario
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "World > A scenario": {
          state: "failed",
          error: "Hook timed out in 2000ms.",
        },
      }),
      expect.output(
        /❯ .*features\/support\/support\.ts:3:\d+\n(?: +\d*\|.*\n)*? +3\| const \{ Given \} = defineSupport\(\(sb\) => sb\.world\(/,
      ),
      expect.outputWithout("Caused by:"),
      expect.outputWithout("worker/vitest/feature.ts"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "the runtime's own, `timeoutLine.ts` has a hook's limit in Storybook's UI",
      ),
    ),
  ],
});
