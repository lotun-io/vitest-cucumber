// The World's maker that never ends (`sb({ world })`, made before each scenario's hooks): Vitest's
// test timeout reported at `sb()`'s call, its cause the World's definition
// (`src/worker/vitest/timeoutFrames.ts`). `sb()` on `defineSupport()`'s line: Safari has no frame of
// a function whose last act is a call, its place then `defineSupport()`'s
// (`src/worker/support/recording.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";

export default testCase({
  name: "a World definition that times out is reported at sb()'s call, its cause the World definition",
  config: shortTimeout,
  files: {
    "features/support/world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport((sb) => sb({
  world: () => new Promise<object>(() => {}),
}));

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
          error: "Test timed out in 2000ms",
        },
      }),
      expect.output(
        /❯ .*features\/support\/world\.ts:3:\d+\n(?: +\d*\|.*\n)*? +3\| const \{ Given \} = defineSupport\(\(sb\) => sb\(\{/,
      ),
      expect.output(
        /Caused by: Error: \[@lotun\/vitest-cucumber\] World definition was still running\n/,
      ),
      expect.outputWithout("worker/vitest/feature.ts"),
      expect.outputWithout("worker/vitest/timeoutCause.ts"),
    ),
    expect.storybook.ui(
      expect.skipped("Vitest's test timeout, the preview has none"),
    ),
  ],
});
