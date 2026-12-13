import { After } from "@lotun/vitest-cucumber";

// After each cart scenario (`@cart`), its cart as it ended, on its test (a Vitest annotation).
After({ tags: "@cart" }, async (world) => {
  await world.annotate("the cart as it ended", "cart", {
    contentType: "application/json",
    body: JSON.stringify(world.cart.lines),
    bodyEncoding: "utf-8",
  });
});
