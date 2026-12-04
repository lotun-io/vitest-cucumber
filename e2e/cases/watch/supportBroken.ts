import { testCase } from "../../utils/cases.ts";
import { fileError, tests } from "../../utils/expect/index.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a first run whose support code throws fails its feature files; the support code fixed reruns them",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/steps/checkout.ts": `
throw new Error("no checkout yet");
`,
    "features/cart.feature": cart,
  },
  expect: [
    tests({ "Cart > Checking out": "skipped" }),
    fileError("features/cart.feature", "no checkout yet"),
  ],
  watch: [
    {
      file: "features/steps/checkout.ts",
      text: checkout(),
      expect: [tests({ "Cart > Checking out": "passed" })],
    },
  ],
});
