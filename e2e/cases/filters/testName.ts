import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { files, ran } from "./_meta.ts";

export default testCase({
  name: "-t runs the scenarios whose names match",
  command: "vitest run -t Paying",
  files,
  expect: [
    tests(
      ran(
        "Cart > Paying <method> > Paying card",
        "Cart > Paying <method> > Paying cash",
      ),
    ),
  ],
});
