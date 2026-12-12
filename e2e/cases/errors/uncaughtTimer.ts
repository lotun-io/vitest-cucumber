import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "an error thrown in a timer fails the step running then, at its line",
  // A page's `error` event, a worker's `uncaughtException`: Storybook's hosts are a page's.
  modes: ["node", "browser", "browser-firefox", "browser-webkit"],
  files: {
    "features/steps/timer.ts": `
import { Then, When } from "@lotun/vitest-cucumber";

When("a timer throws while I wait", () => {
  setTimeout(() => {
    throw new Error("thrown in a timer");
  }, 0);
  return new Promise((resolve) => setTimeout(resolve, 50));
});
Then("nothing more runs", () => {
  throw new Error("a step after the failed one ran");
});
`,
    "features/timer.feature": `
Feature: Timer

  Scenario: Throwing
    When a timer throws while I wait
    Then nothing more runs
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Timer > Throwing": { state: "failed", error: "thrown in a timer" },
      }),
      expect.output("❯ features/timer.feature:4:5\n"),
    ),
  ],
});
