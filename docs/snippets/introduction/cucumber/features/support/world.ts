import { setWorldConstructor, World } from "@cucumber/cucumber";
import { Cart } from "../../../plugin/src/cart.ts";

export class CartWorld extends World {
  cart = new Cart();
}

setWorldConstructor(CartWorld);
