import { testCase } from "../../utils/cases.ts";
import { output, outputWithout, tests } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a hook's error has the hook's frames, no Gherkin line",
  files: {
    "features/steps/steps.ts": steps,
    "features/hooked.feature": `
Feature: Hooked

  @failingHook
  Scenario: Hook fails
    Given a step that fails
`,
  },
  expect: [
    tests({
      "Hooked > Hook fails": { state: "failed", error: "the hook failed" },
    }),
    // A `new`'s column is the engine's (WebKit's after it).
    output(/features\/steps\/steps\.ts:19:\d+/),
    outputWithout("❯ features/hooked.feature:"),
  ],
});
