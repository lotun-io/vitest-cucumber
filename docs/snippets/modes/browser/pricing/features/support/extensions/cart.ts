import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { page } from "vitest/browser";
import { renderCart } from "../../../src/cart.ts";

/** The text of the element with the test id `testId`. */
const text = (testId: string) => page.getByTestId(testId).element().textContent;

export const cart = createExtension((eb) =>
  eb.define(({ Given, When, Then }) => {
    Given("a cart with:", ({ docString }) => {
      renderCart(document.body, JSON.parse(docString?.content ?? "[]"));
    });

    When(
      "I change the quantity of {string} to {int}",
      async (_, product, quantity) => {
        const line = page.getByTestId(`cart-line-${product}`);
        await line.getByTestId("cart-line-quantity").fill(String(quantity));
      },
    );

    Then("the subtotal is {}", (_, price) => {
      expect(text("cart-subtotal")).toBe(price);
    });

    Then("shipping is {}", (_, price) => {
      expect(text("cart-shipping")).toBe(price);
    });

    Then("the total is {}", (_, price) => {
      expect(text("cart-total")).toBe(price);
    });
  }),
);
