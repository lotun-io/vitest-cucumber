import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { newSnapshots } from "../configs.ts";
import { inlineFeature, inlineSteps } from "./_meta.ts";

export default testCase({
  name: "a step's new inline snapshot is written into its step file",
  // Browser mode's: `inlineSnapshotPage.ts`.
  modes: ["node"],
  config: newSnapshots,
  files: {
    "features/steps/steps.ts": inlineSteps(),
    "features/cart.feature": inlineFeature,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Adding": "passed" }),
      expect.written("features/steps/steps.ts", inlineSteps('`"added"`')),
    ),
  ],
});
