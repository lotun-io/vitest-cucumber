import { testCase } from "../../utils/cases.ts";
import { startError } from "../../utils/expect/index.ts";
import { importNotArray } from "../configs.ts";
import { feature } from "./_meta.ts";

export default testCase({
  name: "an import option that isn't a list of globs: Vitest doesn't start",
  config: importNotArray,
  files: { "features/any.feature": feature },
  expect: [
    startError(
      `[@lotun/vitest-cucumber] the "import" option should be an array of your support code's globs`,
    ),
  ],
});
