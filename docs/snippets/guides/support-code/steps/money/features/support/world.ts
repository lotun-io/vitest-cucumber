import { defineSupport } from "@lotun/vitest-cucumber";
import { type Cart, createCart } from "../../src/cart.ts";

export interface World {
  cart: Cart;
  currency: string;
}

export const support = defineSupport((sb) =>
  sb({
    world: (): World => ({
      cart: createCart(),
      currency: "USD",
    }),
  }).parameterType("money", {
    regexp: /\$\d+(?:\.\d{2})?/,
    transformer: (world, text) => ({
      amount: Number(text.slice(1)),
      currency: world.currency,
    }),
  }),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
