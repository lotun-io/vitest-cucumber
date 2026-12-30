import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { supportOutside } from "../configs.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a step file added outside Vitest's root (a monorepo's shared package), then deleted: each reruns the feature files",
  config: supportOutside,
  files: {
    "shared/support/api.ts": api,
    "shared/steps/cart.ts": steps,
    "app/features/cart.feature": cart,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Checking out": "failed" }))],
  watch: [
    {
      file: "shared/steps/checkout.ts",
      text: checkout(),
      expect: [
        expect.vitest(expect.tests({ "Cart > Checking out": "passed" })),
      ],
    },
    {
      file: "shared/steps/checkout.ts",
      expect: [
        expect.vitest(expect.tests({ "Cart > Checking out": "failed" })),
      ],
    },
  ],
});
