import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { unknownLanguage } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "a language Gherkin doesn't have: Vitest doesn't start",
  config: unknownLanguage,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        `[@lotun/vitest-cucumber] the "language" option "xx" isn't a Gherkin language, use one of Gherkin's language codes`,
      ),
    ),
  ],
});
