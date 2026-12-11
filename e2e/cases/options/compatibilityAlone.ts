import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatibilityAlone } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "cucumberCompatibility() without cucumber() in the project's plugins: Vitest doesn't start",
  modes: ["node"],
  config: compatibilityAlone,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        "[@lotun/vitest-cucumber] cucumberCompatibility() needs cucumber() in the same project's plugins",
      ),
    ),
  ],
});
