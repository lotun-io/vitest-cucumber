import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { smokeTags } from "../configs.ts";
import { files, ran } from "./_meta.ts";

export default testCase({
  name: "--tags-filter runs the scenarios its expression matches",
  config: smokeTags,
  files,
  expect: [
    tests(
      ran(
        "Cart > Adding",
        "Cart > Paying <method> > Paying card",
        "Cart > Paying <method> > Paying cash",
      ),
    ),
  ],
});
