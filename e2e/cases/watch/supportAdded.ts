import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a step file added, then saved, then deleted: each reruns the feature files with the support code as it is",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/cart.feature": cart,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Checking out": "failed" }))],
  watch: [
    {
      file: "features/steps/checkout.ts",
      text: checkout(),
      expect: [
        expect.vitest(expect.tests({ "Cart > Checking out": "passed" })),
      ],
    },
    {
      file: "features/steps/checkout.ts",
      text: checkout(' throw new Error("not checked out"); '),
      expect: [
        expect.vitest(expect.tests({ "Cart > Checking out": "failed" })),
      ],
    },
    {
      file: "features/steps/checkout.ts",
      expect: [
        expect.vitest(expect.tests({ "Cart > Checking out": "failed" })),
      ],
    },
  ],
});
