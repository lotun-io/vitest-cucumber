import { After } from "@lotun/vitest-cucumber";
import { TestRunner } from "vitest";

// After each scenario, its cart as it ended, on its test (a Vitest annotation).
After(async (world) => {
  await TestRunner.getCurrentTest()?.context.annotate("the cart as it ended", "cart", {
    contentType: "application/json",
    body: JSON.stringify(world.cart.lines),
  });
});
