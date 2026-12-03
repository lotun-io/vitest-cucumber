import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { files, ran } from "./_meta.ts";

export default testCase({
  name: "file:line at an outline's line runs its examples",
  command: "vitest run features/cart.feature:11",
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
