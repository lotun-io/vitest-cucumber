import { testCase } from "../../utils/cases.ts";
import { fileError, output, outputWithout } from "../../utils/expect/index.ts";
import { feature, steps } from "./_meta.ts";

export default testCase({
  name: "a support file's error as it loads has its own frames, none of the feature module's",
  files: {
    "features/steps/steps.ts": steps,
    "features/steps/broken.ts": `
throw new Error("broken support");
`,
    "features/errors.feature": feature,
  },
  expect: [
    fileError("features/errors.feature", "broken support"),
    output("❯ features/steps/broken.ts:1:7\n"),
    outputWithout("importSupport"),
  ],
});
