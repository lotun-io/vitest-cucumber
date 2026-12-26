import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { payFeature, payStories, project } from "./_meta.ts";

export default testCase({
  name: "a scenario and an ordinary story run together: each one's test, no other",
  files: project({ "features/pay.feature": payFeature() }),
  expect: [expect.storybook.ui.dev(expect.stories(payStories))],
  watch: [
    {
      run: ["button--primary", "button-feature-pay--abroad-by-card"],
      expect: [
        expect.storybook.ui.run(
          expect.tests({
            Primary: "passed",
            Secondary: "skipped",
            "Pay > By card": "skipped",
            "Pay > Cash/card": "skipped",
            "Pay > Abroad > By card": "passed",
          }),
          expect.storyResults({
            "button--primary": "passed",
            "button-feature-pay--abroad-by-card": "passed",
          }),
        ),
      ],
    },
  ],
});
