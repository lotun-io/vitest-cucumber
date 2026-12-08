import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { files, ran } from "./_meta.ts";

export default testCase({
  name: "file:line at a scenario's line runs that scenario",
  command: "vitest run features/cart.feature:5",
  files,
  expect: [expect.vitest(expect.tests(ran("Cart > Adding")))],
});
