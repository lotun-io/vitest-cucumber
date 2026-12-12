import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a hook's error has the hook's frames, no Gherkin line",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/hooked.feature": `
Feature: Hooked

  @failingHook
  Scenario: Hook fails
    Given a step that fails
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Hooked > Hook fails": { state: "failed", error: "the hook failed" },
      }),
      expect.output(/features\/steps\/steps\.ts:19:\d+/),
      expect.outputWithout("❯ features/hooked.feature:"),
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
