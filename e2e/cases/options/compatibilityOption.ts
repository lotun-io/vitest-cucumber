import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatibilityOption } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "the compatibility option, gone (defineSupport's now): Vitest doesn't start",
  config: compatibilityOption,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        `[@lotun/vitest-cucumber] the "compatibility" option is gone: the support code says it in its defineSupport call, defineSupport({ compatibility: ["@cucumber/cucumber"] })`,
      ),
    ),
  ],
});
