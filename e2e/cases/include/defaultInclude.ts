import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { defaultInclude } from "../configs.ts";
import { features } from "./_meta.ts";

export default testCase({
  name: "without an include of its own, Vitest finds no feature file (its default is test files)",
  config: defaultInclude,
  files: features,
  expect: [expect.vitest(expect.tests({}))],
});
