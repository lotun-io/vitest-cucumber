// What Guides › Support code › Steps says of parameter types (`./world.ts`, `./steps/total.ts`),
// checked: the step the page doesn't show, not quoted. `{money}` from `.parameterType()`, typed in
// every support file through `Register`.
import { Given } from "@lotun/vitest-cucumber";

Given("a {string} costing {money}", (world, product, price) => {
  world.cart.add(product, price);
});
