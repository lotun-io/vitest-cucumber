import { defineSupport } from "@lotun/vitest-cucumber";
import { createCart } from "../../src/cart.ts";

export const support = defineSupport().world(() => ({ cart: createCart() }));

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
