import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, project } from "./_meta.ts";

/** A module the steps import: the label the button is expected to say. */
const expected = (label: string) => `
export const expectedLabel = ${JSON.stringify(label)};
`;

export default testCase({
  name: "a module a support file imports saved: the steps run with it",
  files: project({
    "features/expected.ts": expected("Primary"),
    "features/steps/expected.ts": `
import { getCurrentStory } from "@lotun/storybook-cucumber";
import { expect } from "storybook/test";
import { expectedLabel } from "../expected.ts";
import { Then } from "../support/api.ts";

Then("the button says what's expected", async () => {
  await expect(
    getCurrentStory<{ canvasElement: HTMLElement }>()!.canvasElement.textContent,
  ).toBe(expectedLabel);
});
`,
    "features/button.feature": buttonFeature().replace(
      'Then the button says "Primary"',
      "Then the button says what's expected",
    ),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({
        "button-feature-button--pressed": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            "✓ Then the button says what's expected",
          ],
        },
      }),
    ),
  ],
  watch: [
    {
      file: "features/expected.ts",
      text: expected("Secondary"),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": {
              status: "failed",
              steps: [
                '✓ Given the stories of "src/Button.stories.ts"',
                '✓ Given the "Primary" story',
                "✗ Then the button says what's expected",
              ],
              error: "expected 'Primary' to be 'Secondary'",
            },
          }),
        ),
      ],
    },
  ],
});
