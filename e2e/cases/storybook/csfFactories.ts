import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { csfFactories } from "../configs.ts";
import { logModule } from "../logModule.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "with a CSF factories preview listing the addon's `cucumber()`, scenarios run on a factory stories file's stories (`meta.story()`, an `.extend(…)` of one), BeforeAll before the first story renders, in Storybook's UI too",
  config: csfFactories,
  files: {
    "features/support/log.ts": logModule,
    ...project({
      "features/support/api.ts": `
import { storybook } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

// Each scenario's World: its story, Storybook's own context.
export const { Given, When, Then, Before, BeforeAll, AfterAll } = defineSupport((sb) =>
  sb.extend({ storybook }).world(({ extensions }) => ({
    story: extensions.storybook.story<StoryContext>(),
  })),
);
`,
      "features/support/hooks.ts": `
import { AfterAll, BeforeAll } from "./api.ts";
import { log } from "./log.ts";

BeforeAll(() => log("BeforeAll"));
AfterAll(() => log("AfterAll"));
`,
      "src/Button.stories.ts": `
import { createElement } from "react";
import preview from "../.storybook/preview.ts";
import { log } from "../features/support/log.ts";
import { Button } from "./Button.ts";

const meta = preview.meta({
  title: "Button",
  render: (args: { label: string }) => {
    log(\`render \${args.label}\`);
    return createElement(Button, args);
  },
  args: { label: "Button" },
});

export const Basic = meta.story();
export const Primary = meta.story({ args: { label: "Primary" } });
export const Large = Primary.extend({ args: { label: "Large" } });
`,
      "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Basic
    Given the "Basic" story
    Then the button says "Button"

  Scenario: Large
    Given the "Large" story
    Then the button says "Large"
`,
    }),
  },
  expect: [
    expect.vitest(
      expect.tests({ "Button > Basic": "passed", "Button > Large": "passed" }),
      expect.written(
        "log.txt",
        `
BeforeAll
render Button
render Large
AfterAll
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--basic": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Basic" story',
            '✓ Then the button says "Button"',
          ],
        },
        "button-feature-button--large": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Large" story',
            '✓ Then the button says "Large"',
          ],
        },
      }),
      expect.written(
        "log.txt",
        `
BeforeAll
render Button
render Large
`,
      ),
    ),
  ],
});
