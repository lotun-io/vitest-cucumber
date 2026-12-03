import { testCase } from "../../utils/cases.ts";
import { listed } from "../../utils/expect/index.ts";
import { files } from "./_meta.ts";

export default testCase({
  name: "vitest list with file:line lists that example only",
  command: "vitest list features/cart.feature:18",
  files,
  expect: [listed({ "Cart > Paying <method> > Paying cash": { line: 18 } })],
});
