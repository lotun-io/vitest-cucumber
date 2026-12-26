import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { feature, log } from "./_meta.ts";

export default testCase({
  name: "cucumber's `world` and `context`: the test case's World in steps, hooks and transformers (the plugin's too, across awaits; whatever is done to it done to the World), the run's context in BeforeAll and AfterAll, cucumber's error elsewhere",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export class Cart {
  items: string[] = [];
}

export const { Given } = defineSupport((sb) =>
  sb
    .context(({ parameters }) => ({ parameters }))
    .world(() => new Cart()),
);
`,
    "features/support/hooks.ts": `
import { AfterAll, Before, BeforeAll, context, world } from "@cucumber/cucumber";
import { log } from "./log.ts";

BeforeAll(() => {
  log(\`BeforeAll context \${JSON.stringify(context.parameters)}\`);
  try {
    log(String(world.items));
  } catch (error) {
    log(\`BeforeAll world: \${(error as Error).message}\`);
  }
});
Before(() => {
  world.items.push("from Before");
});
AfterAll(() => {
  log(\`AfterAll context \${JSON.stringify(context.parameters)}\`);
});
`,
    "features/steps/cart.ts": `
import { defineParameterType, Then, When, world } from "@cucumber/cucumber";
import { Cart, Given } from "../support/api.ts";
import { log } from "../support/log.ts";

defineParameterType({
  name: "color",
  regexp: /red|blue/,
  transformer: (color: string) => \`\${color} (\${world.constructor.name})\`,
});

// The plugin's own step: cucumber's \`world\` is its World too.
Given("an empty cart", async () => {
  await new Promise((resolve) => setTimeout(resolve, 5));
  log(\`Given \${JSON.stringify(world.items)}\`);
});
When("I add a {color} ball", async (color: string) => {
  await new Promise((resolve) => setTimeout(resolve, 5));
  world.items.push(color);
});
Then("the cart has {int} item(s)", (count: number) => {
  log(\`Then \${JSON.stringify(world.items)} \${String(count)}\`);
  // Whatever is done to it is done to the World.
  world.checked = true;
  Object.defineProperty(world, "note", { value: "kept", configurable: true, enumerable: true });
  log(
    \`its World: \${String("items" in world)} \${String(world instanceof Cart)} \${Object.keys(world).join(",")} \${String(Object.isExtensible(world))}\`,
  );
  delete world.note;
  log(\`note deleted: \${String(!("note" in world))}\`);
});
`,
    "features/cart.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Adding": "passed" }),
      expect.written(
        "log.txt",
        `
BeforeAll context {}
BeforeAll world: Attempted to access \`world\` from incorrect scope; only applicable to steps and case-level hooks
Given ["from Before"]
Then ["from Before","red (Cart)"] 1
its World: true true items,checked,note true
note deleted: true
AfterAll context {}
`,
      ),
    ),
  ],
});
