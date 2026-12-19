import { defineSupport } from "@lotun/vitest-cucumber";
import { cartExtension } from "cart-steps";

export const support = defineSupport((sb) =>
  sb({
    world: () => ({
      currency: "USD",
      total: 0,
    }), // what the package needs, and more
  }).extend(cartExtension),
);
