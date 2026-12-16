import { setWorldConstructor, World } from "@cucumber/cucumber";
import { createCart } from "../../../plugin/src/cart.ts";

export class CartWorld extends World {
  cart = createCart();
}

setWorldConstructor(CartWorld);
