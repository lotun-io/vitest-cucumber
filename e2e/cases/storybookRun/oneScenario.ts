import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { payFeature, payStories, project } from "./_meta.ts";

/** A run of the story `id`: of the feature's tests, `ran` alone. */
const runOf = (id: string, ran: string) => ({
  run: [id] as const,
  expect: [
    expect.storybook.ui.run(
      expect.tests({
        "Pay > By card": "skipped",
        "Pay > Cash/card": "skipped",
        "Pay > Abroad > By card": "skipped",
        [ran]: "passed",
      }),
      expect.storyResults({ [id]: "passed" }),
    ),
  ],
});

export default testCase({
  name: "a scenario run alone runs its own test: one of two of the same name, a name with a slash",
  files: project({ "features/pay.feature": payFeature() }),
  expect: [expect.storybook.ui.dev(expect.stories(payStories))],
  watch: [
    runOf("button-feature-pay--by-card", "Pay > By card"),
    runOf("button-feature-pay--abroad-by-card", "Pay > Abroad > By card"),
    runOf("button-feature-pay--cash-card", "Pay > Cash/card"),
  ],
});
