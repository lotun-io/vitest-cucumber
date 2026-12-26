import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { createCart } from "../../../src/cart.ts";

export const cart = createExtension((eb) =>
  eb
    .world(() => ({ cart: createCart() }))
    .define(({ Given, When, Then }) => {
      When("I add {int} {string}", ({ world }, quantity, product) => {
        world.cart.add(product, quantity);
      });

      Then("the lines are:", ({ world, dataTable }) => {
        const lines = dataTable?.hashes().map(({ product, quantity }) => ({
          product,
          quantity: Number(quantity),
        }));
        expect(world.cart.lines).toEqual(lines);
      });

      Then("the receipt is:", ({ world, docString }) => {
        expect(world.cart.receipt()).toBe(docString?.content);
      });

      // `Given a cart`, or `Given a cart:` with a data table or a JSON doc string.
      Given("a cart(:)", ({ world, dataTable, docString }) => {
        const lines =
          dataTable?.hashes() ?? JSON.parse(docString?.content ?? "[]");
        for (const { product, quantity } of lines) {
          world.cart.add(product, Number(quantity));
        }
      });

      // Not quoted: the feature's other step.
      Then("the cart has {int} item(s)", ({ world }, items) => {
        expect(world.cart.items).toBe(items);
      });
    }),
);
