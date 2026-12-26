// A story test whose loader times out (a hook's limit: `src/worker/vitest/hostParts.ts`): Vitest goes on, to its
// next attempt and the next scenario's test, and the first attempt's story ends its loading while
// that one runs. Its play is its own attempt's, whose test is over: it plays nothing.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { timeoutRetried } from "../configs.ts";
import { logModule } from "../logModule.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a story test that times out as its story loads: the story, loaded late, plays nothing in the tests after it",
  modes: ["storybook"],
  config: timeoutRetried,
  files: {
    "features/support/log.ts": logModule,
    ...project({
      "src/Slow.stories.ts": `
import { createElement } from "react";
import { Button } from "./Button.ts";

export default {
  title: "Slow",
  render: (args: { label: string }) => createElement(Button, args),
};

let loads = 0;

export const Slow = {
  args: { label: "Slow" },
  // Its first load alone outlasts its limit (2000 ms), and the half second it has to end.
  loaders: [
    async () => {
      loads += 1;
      if (loads === 1) {
        await new Promise((resolve) => setTimeout(resolve, 3500));
      }
    },
  ],
};

export const Quick = { args: { label: "Quick" } };
`,
      "features/steps/look.ts": `
import { When } from "../support/api.ts";
import { log } from "../support/log.ts";

When("I look at it", ({ world }) => {
  log(\`looked at \${String(world.story.args.label)}\`);
});
When("I wait {int} ms", async (_, time) => {
  log("waiting");
  await new Promise((resolve) => setTimeout(resolve, time));
  log("waited");
});
`,
      "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Slow.stories.ts"

  Scenario: Slow to load
    Given the "Slow" story
    When I look at it

  Scenario: After it
    Given the "Quick" story
    When I wait 1500 ms
    And I look at it
`,
    }),
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Slow to load": "passed",
        "Button > After it": "passed",
      }),
      expect.written(
        "log.txt",
        `
looked at Slow
waiting
waited
looked at Quick
`,
      ),
    ),
  ],
});
