import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a step file saved reruns the feature files with its new code",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/steps/checkout.ts": checkout(),
    "features/cart.feature": cart,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Checking out": "passed" }))],
  watch: [
    {
      file: "features/steps/checkout.ts",
      text: checkout(' throw new Error("not checked out"); '),
      expect: [
        expect.vitest(
          expect.tests({ "Cart > Checking out": "failed" }),
          expect.testError("Cart > Checking out", "not checked out"),
        ),
      ],
    },
  ],
});
