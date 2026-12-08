import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { files } from "./_meta.ts";

export default testCase({
  name: "vitest list lists every scenario and example, at its line, with its tags",
  command: "vitest list",
  files,
  expect: [
    expect.vitest(
      expect.listed({
        "Cart > Adding": { line: 5, tags: ["@cart", "@smoke"] },
        "Cart > Removing": { line: 8, tags: ["@cart"] },
        "Cart > Paying <method> > Paying card": {
          line: 17,
          tags: ["@cart", "@smoke"],
        },
        "Cart > Paying <method> > Paying cash": {
          line: 18,
          tags: ["@cart", "@smoke"],
        },
        "Cart > Discounts > A coupon": { line: 22, tags: ["@cart"] },
      }),
    ),
  ],
});
