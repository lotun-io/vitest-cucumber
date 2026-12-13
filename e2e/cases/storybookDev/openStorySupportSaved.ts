import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import {
  buttonFeature,
  pressedStory,
  project,
  supportWithHooks,
} from "./_meta.ts";

/** A module a step file imports: the label the button is expected to say, and `more` after it. */
const expected = (more = "") => `
export const expectedLabel = "Primary";
${more}`;

/** The step file that imports it, and `more` after its step. */
const expectedStep = (more = "") => `
import { getCurrentStory } from "@lotun/storybook-cucumber";
import { expect } from "storybook/test";
import { expectedLabel } from "../expected.ts";
import { Then } from "../support/api.ts";

Then("the button says what's expected", async () => {
  await expect(
    getCurrentStory<{ canvasElement: HTMLElement }>()!.canvasElement.textContent,
  ).toBe(expectedLabel);
});
${more}`;

/** The story's play: every step defined, in a page whose support code is whole. */
const played = {
  status: "passed" as const,
  steps: [
    '✓ Given the stories of "src/Button.stories.ts"',
    '✓ Given the "Primary" story',
    "✓ Then the button says what's expected",
  ],
};

export default testCase({
  name: "a support file saved, or a module one imports: an open story's page loads again, with all its support code",
  files: project({
    "features/support/api.ts": supportWithHooks,
    // A file the saves never touch: its hook runs again only in a page that loads again.
    // `console.error`: the console check reads a page's errors and groups.
    "features/steps/hooks.ts": `
import { BeforeAll } from "../support/api.ts";

BeforeAll(() => {
  console.error("BeforeAll ran");
});
`,
    "features/expected.ts": expected(),
    "features/steps/expected.ts": expectedStep(),
    "features/button.feature": buttonFeature().replace(
      'Then the button says "Primary"',
      "Then the button says what's expected",
    ),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, {
        story: played,
        console: "BeforeAll ran",
      }),
    ),
  ],
  watch: [
    {
      file: "features/steps/expected.ts",
      text: expectedStep(`
Then("the button says something", () => {});
`),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            reloaded: true,
            story: played,
            console: "BeforeAll ran",
          }),
        ),
      ],
    },
    {
      file: "features/expected.ts",
      text: expected(`
export const otherLabel = "Secondary";
`),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            reloaded: true,
            story: played,
            console: "BeforeAll ran",
          }),
        ),
      ],
    },
  ],
});
