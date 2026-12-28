// A module a step file imports, outside the project's `import` globs: no support file itself.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, cart, steps } from "./_meta.ts";

/** The app's module the step calls, its code `code`. */
const app = (code = "") => `
export const checkOut = () => {${code}};
`;

export default testCase({
  name: "a module a step file imports saved reruns the feature files with its new code",
  files: {
    "src/checkOut.ts": app(),
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/steps/checkout.ts": `
import { checkOut } from "../../src/checkOut.ts";
import { Then } from "../support/api.ts";

Then("the cart is checked out", () => checkOut());
`,
    "features/cart.feature": cart,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Checking out": "passed" }))],
  watch: [
    {
      file: "src/checkOut.ts",
      text: app(' throw new Error("not checked out"); '),
      expect: [
        expect.vitest(
          expect.tests({ "Cart > Checking out": "failed" }),
          expect.testError("Cart > Checking out", "not checked out"),
        ),
      ],
    },
  ],
});
