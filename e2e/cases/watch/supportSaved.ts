import { testCase } from "../../utils/cases.ts";
import { testError, tests } from "../../utils/expect/index.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a step file saved reruns the feature files with its new code",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/steps/checkout.ts": checkout(),
    "features/cart.feature": cart,
  },
  expect: [tests({ "Cart > Checking out": "passed" })],
  watch: [
    {
      file: "features/steps/checkout.ts",
      text: checkout(' throw new Error("not checked out"); '),
      expect: [
        tests({ "Cart > Checking out": "failed" }),
        testError("Cart > Checking out", "not checked out"),
      ],
    },
  ],
});
