import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "cucumberCompatibility() in a browser project (cucumber's own code needs Node.js): Vitest doesn't start",
  modes: ["browser"],
  config: compatible,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        "[@lotun/vitest-cucumber] cucumberCompatibility() runs in node mode only: @cucumber/cucumber's own code needs Node.js, and this project runs its tests in a browser",
      ),
    ),
  ],
});
