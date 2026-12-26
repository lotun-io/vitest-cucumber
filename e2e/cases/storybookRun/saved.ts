import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonStories } from "../storybook/_meta.ts";
import { payFeature, payStories, project } from "./_meta.ts";

/** The preview's stories once the scenario in the rule is renamed and fails, under `title`. */
const failing = (title: string) => ({
  ...Object.fromEntries(
    Object.entries(payStories)
      .filter(([id]) => !id.includes("abroad"))
      .map(([id, story]) => [
        id.replace("button-feature-pay", `${title}-feature-checkout`),
        story,
      ]),
  ),
  [`${title}-feature-checkout--abroad-in-cash`]: {
    status: "failed" as const,
    steps: [
      '✓ Given the stories of "src/Button.stories.ts"',
      '✓ Given the "Secondary" story',
      '✗ Then the button says "Nothing"',
    ],
  },
});

/** A run of the renamed scenario under `title`: it alone, failed, its error in Storybook too. */
const failedRun = (title: string) => {
  const id = `${title}-feature-checkout--abroad-in-cash`;
  const error = "expected 'Secondary' to be 'Nothing'";
  return {
    run: [id] as const,
    expect: [
      expect.storybook.ui.run(
        expect.tests({
          "Checkout > By card": "skipped",
          "Checkout > Cash/card": "skipped",
          "Checkout > Abroad > In cash": { state: "failed", error },
        }),
        expect.storyResults({ [id]: { status: "failed", error } }),
      ),
    ],
  };
};

export default testCase({
  name: "run after a save: the feature and the scenario renamed, their stories file titled anew, a failure shown",
  files: project({ "features/pay.feature": payFeature() }),
  expect: [expect.storybook.ui.dev(expect.stories(payStories))],
  watch: [
    {
      run: ["button-feature-pay--abroad-by-card"],
      expect: [
        expect.storybook.ui.run(
          expect.storyResults({
            "button-feature-pay--abroad-by-card": "passed",
          }),
        ),
      ],
    },
    {
      file: "features/pay.feature",
      text: payFeature("Checkout", "In cash", "Nothing"),
      expect: [expect.storybook.ui.dev(expect.stories(failing("button")))],
    },
    failedRun("button"),
    {
      file: "src/Button.stories.ts",
      text: buttonStories.replace('title: "Button"', 'title: "Knob"'),
      expect: [expect.storybook.ui.dev(expect.stories(failing("knob")))],
    },
    failedRun("knob"),
  ],
});
