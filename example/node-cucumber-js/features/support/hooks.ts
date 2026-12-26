// The hooks, written for `@cucumber/cucumber`: its `After`, its tag expressions, the World as `this`.
import { After } from "@cucumber/cucumber";
import type { ShopWorld } from "./support.ts";

// After each cart scenario (`@cart`), its cart as it ended, on its test (a Vitest annotation).
After({ tags: "@cart" }, async function (this: ShopWorld) {
  await this.annotate("the cart as it ended", "cart", {
    contentType: "application/json",
    body: JSON.stringify(this.cart.lines),
    bodyEncoding: "utf-8",
  });
});
