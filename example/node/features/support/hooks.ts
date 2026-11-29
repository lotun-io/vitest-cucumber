import { After } from "@cucumber/cucumber";
import type { ShopWorld } from "./world.ts";

// After each scenario, its cart as it ended, attached to its test.
After((world: ShopWorld) => {
  world.attach(JSON.stringify(world.cart.lines), "application/json");
});
