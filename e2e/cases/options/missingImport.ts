import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { missingImport } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "without the import option, Vitest doesn't start",
  config: missingImport,
  files: { "features/any.feature": feature },
  expect: [
    expect.vitest(
      expect.startError(
        `[@lotun/vitest-cucumber] the "import" option is missing, give it your support code's globs`,
      ),
    ),
  ],
});
