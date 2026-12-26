// The cart's steps: Chakra UI's cart (`src/components/Cart.tsx`) rendered in the page itself
// (Vitest's browser mode), used as Vitest's own browser tests do (`page`, `userEvent`,
// `expect.element`).
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Cart } from "../../../src/components/Cart.tsx";
import { shop } from "./shop.tsx";

/** The cart's line of `product`. */
const line = (product: string) => page.getByTestId(`cart-line-${product}`);

/** The text of the element with the test id `testId`. */
const text = (testId: string) => page.getByTestId(testId).element().textContent;

export const cart = createExtension((eb) =>
  eb
    // Its World is the shop's.
    .extend({ shop })
    .world(({ extensions }) => extensions.shop)
    .define(({ Given, When, Then }) => {
      Given("a cart with:", async ({ world, docString }) => {
        await world.render(<Cart lines={JSON.parse(docString?.content ?? "[]")} />);
      });

      When("I change the quantity of {string} to {int}", async (_, product, quantity) => {
        const input = line(product).getByTestId("cart-line-quantity");
        await userEvent.clear(input);
        await userEvent.type(input, String(quantity));
        await userEvent.tab();
      });

      When("I remove {string}", async (_, product) => {
        await line(product).getByTestId("cart-line-remove").click();
      });

      Then("the subtotal is {}", (_, price) => {
        expect(text("cart-subtotal")).toBe(price);
      });

      Then("shipping is {}", (_, price) => {
        expect(text("cart-shipping")).toBe(price);
      });

      Then("the total is {}", (_, price) => {
        expect(text("cart-total")).toBe(price);
      });

      Then("the cart has {int} item(s)", (_, count) => {
        expect(text("cart-title")).toBe(
          `My cart (${String(count)} ${count === 1 ? "item" : "items"})`,
        );
      });

      Then("the cart is empty", async () => {
        await expect.element(page.getByTestId("cart-empty")).toBeVisible();
      });
    }),
);
