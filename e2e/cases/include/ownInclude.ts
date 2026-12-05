import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { specsInclude } from "../configs.ts";
import { features } from "./_meta.ts";

export default testCase({
  name: "the project's own include is which feature files run",
  config: specsInclude,
  files: features,
  expect: [tests({ "B > In specs": "passed" })],
});
