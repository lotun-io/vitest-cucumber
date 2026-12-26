import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "cucumber's settings calls are ignored, each warned of in the feature file's output: the World defineSupport's .world()'s, no default timeout",
  config: compatible,
  files: {
    "features/support/support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport((sb) => sb.world(() => ({ kind: "defineSupport's" })));
`,
    "features/steps/cart.ts": `
import { Given, setDefaultTimeout, setParallelCanAssign, setWorldConstructor } from "@cucumber/cucumber";

class Cart {
  kind = "cucumber's";
}

setDefaultTimeout(1);
setWorldConstructor(Cart);
setParallelCanAssign(() => false);

Given("a slow cart", async function (this: { kind: string }) {
  await new Promise((resolve) => setTimeout(resolve, 50));
  if (this.kind !== "defineSupport's") {
    throw new Error(\`the World is \${this.kind}\`);
  }
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Slow
    Given a slow cart
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Slow": "passed" }),
      expect.output(
        `stderr | features/cart.feature
[@lotun/vitest-cucumber] setDefaultTimeout is ignored, set defineSupport's .timeouts(), or Vitest's testTimeout and hookTimeout, instead
[@lotun/vitest-cucumber] setWorldConstructor is ignored, make the World with defineSupport's .world() instead
[@lotun/vitest-cucumber] setParallelCanAssign is ignored, Vitest decides which worker runs each feature file
`,
      ),
    ),
  ],
});
