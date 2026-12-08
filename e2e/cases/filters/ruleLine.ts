import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { files, ran } from "./_meta.ts";

export default testCase({
  name: "file:line at a rule's line runs its scenarios",
  command: "vitest run features/cart.feature:20",
  files,
  expect: [expect.vitest(expect.tests(ran("Cart > Discounts > A coupon")))],
});
