import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { payFeature, payStories, project } from "./_meta.ts";

export default testCase({
  name: "every story run: every scenario's test and every ordinary story's",
  files: project({ "features/pay.feature": payFeature() }),
  expect: [expect.storybook.ui.dev(expect.stories(payStories))],
  watch: [
    {
      run: "all",
      expect: [
        expect.storybook.ui.run(
          expect.tests({
            // The harness' own stories file's (`src/Empty.stories.ts`).
            Basic: "passed",
            Primary: "passed",
            Secondary: "passed",
            "Pay > By card": "passed",
            "Pay > Cash/card": "passed",
            "Pay > Abroad > By card": "passed",
          }),
          expect.storyResults({
            "empty--basic": "passed",
            "button--primary": "passed",
            "button--secondary": "passed",
            "button-feature-pay--by-card": "passed",
            "button-feature-pay--cash-card": "passed",
            "button-feature-pay--abroad-by-card": "passed",
          }),
        ),
      ],
    },
  ],
});
