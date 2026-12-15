import { defineSupport } from "@lotun/vitest-cucumber";
import { Cart } from "../../src/cart.ts";

export const support = defineSupport({
  world: () => ({ cart: new Cart() }),
});

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
