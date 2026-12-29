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

      Then("the lines are:", ({ world, step }) => {
        const lines = step.dataTable?.hashes().map(({ product, quantity }) => ({
          product,
          quantity: Number(quantity),
        }));
        expect(world.cart.lines).toEqual(lines);
      });

      Then("the receipt is:", ({ world, step }) => {
        expect(world.cart.receipt()).toBe(step.docString?.content);
      });

      // `Given a cart`, or `Given a cart:` with a data table or a JSON doc string.
      Given("a cart(:)", ({ world, step }) => {
        const lines =
          step.dataTable?.hashes() ??
          JSON.parse(step.docString?.content ?? "[]");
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
