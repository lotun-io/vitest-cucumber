import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { files, ran } from "./_meta.ts";

export default testCase({
  name: "file:line at an example's row runs that example",
  command: "vitest run features/cart.feature:18",
  files,
  expect: [
    expect.vitest(expect.tests(ran("Cart > Paying <method> > Paying cash"))),
  ],
});
