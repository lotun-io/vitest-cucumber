import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { removingOnly } from "../configs.ts";
import { files } from "./_meta.ts";

export default testCase({
  name: "vitest list -t lists the scenarios whose names match",
  config: removingOnly,
  command: "vitest list",
  files,
  expect: [expect.vitest(expect.listed({ "Cart > Removing": { line: 8 } }))],
});
