import { defineSupport } from "@lotun/vitest-cucumber";
import { type Cart, createCart } from "../../src/cart.ts";
import { cartSteps } from "./cart.ts";
import { paymentSteps } from "./payment.ts";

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
  })
    .extend(cartSteps)
    .extend(paymentSteps),
);
