import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { unknownCompatibility } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "a compatibility library the plugin doesn't know: Vitest doesn't start",
  config: unknownCompatibility,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        `[@lotun/vitest-cucumber] the "compatibility" option can't name "cucumber", only "@cucumber/cucumber"`,
      ),
    ),
  ],
});
