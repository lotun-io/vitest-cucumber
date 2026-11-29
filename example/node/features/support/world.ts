import { setWorldConstructor, World } from "@cucumber/cucumber";
import { Cart } from "../../src/cart.ts";
import type { CardDetails } from "../../src/payment.ts";

/** Each scenario's World: its cart, and the card it checks. */
export class ShopWorld extends World {
  cart = new Cart();
  card: CardDetails = { name: "", number: "", expiry: "", cvc: "" };
}

setWorldConstructor(ShopWorld);
