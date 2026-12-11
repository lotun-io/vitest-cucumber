import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { unknownCompatibility } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "cucumberCompatibility() of a library it doesn't run: Vitest doesn't start",
  modes: ["node"],
  config: unknownCompatibility,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        `[@lotun/vitest-cucumber] cucumberCompatibility() can't run "cucumber", only "@cucumber/cucumber"`,
      ),
    ),
  ],
});
