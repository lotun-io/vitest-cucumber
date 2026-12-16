import { defineSupport } from "@lotun/vitest-cucumber";
import { createCart } from "../../src/cart.ts";

export const { Given, When, Then, Before, After } = defineSupport().world(
  () => ({ cart: createCart() }),
);
