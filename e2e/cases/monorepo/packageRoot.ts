import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { packageRoot } from "../configs.ts";
import { packageFiles } from "./_meta.ts";

export default testCase({
  name: "a package as Vitest's root runs with its own support code alone",
  config: packageRoot,
  files: { ...packageFiles("a"), ...packageFiles("b") },
  expect: [expect.vitest(expect.tests({ "A > In package a": "passed" }))],
});
