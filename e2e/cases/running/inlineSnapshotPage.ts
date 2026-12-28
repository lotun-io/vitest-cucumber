// Vitest's bug (`docs/content/developers/issues.mdx` 39): a page writes a new inline snapshot only
// into the test file itself. This fails once Vitest has fixed it: `inlineSnapshot.ts` then runs in
// browser mode too, in place of this one.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { newSnapshots } from "../configs.ts";
import { inlineFeature, inlineSteps } from "./_meta.ts";

export default testCase({
  name: "a step's new inline snapshot can't be written from the page, and the run says so",
  modes: ["browser"],
  config: newSnapshots,
  files: {
    "features/steps/steps.ts": inlineSteps(),
    "features/cart.feature": inlineFeature,
  },
  expect: [
    expect.vitest(
      expect.output(/Access denied to "\/features\/steps\/steps\.ts"/),
      expect.written("features/steps/steps.ts", inlineSteps()),
    ),
  ],
});
