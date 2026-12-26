import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

/** Each scenario's World: its cart's lines. */
interface World {
  lines: { product: string; price: number; quantity: number }[];
}

export const cart = createExtension((eb) =>
  eb
    .world((): World => ({ lines: [] }))
    .define(({ Given, When, Then }) => {
      Given("a cart with:", ({ world, docString }) => {
        world.lines = JSON.parse(docString?.content ?? "[]");
      });

      When("I remove {string}", ({ world }, product) => {
        world.lines = world.lines.filter((line) => line.product !== product);
      });

      Then("the cart has {int} item(s)", ({ world }, count) => {
        const items = world.lines.reduce((sum, line) => sum + line.quantity, 0);
        expect(items).toBe(count);
      });
    }),
);
