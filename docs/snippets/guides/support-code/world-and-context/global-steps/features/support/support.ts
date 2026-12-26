import { defineSupport } from "@lotun/vitest-cucumber";
import { createCart } from "../../src/cart.ts";

export const support = defineSupport((sb) =>
  sb.world(() => ({ cart: createCart() })),
);

// Types the package's own `Given`, `When`, … by this support.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
