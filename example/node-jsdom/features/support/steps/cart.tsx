// The cart's steps: Chakra UI's cart (`src/components/Cart.tsx`) rendered into jsdom's document and
// used as a user does, with Testing Library (`screen`, `world.user`).
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { screen, within } from "@testing-library/react";
import { expect } from "vitest";
import { Cart } from "../../../src/components/Cart.tsx";
import { renderInShop } from "../render.tsx";

/** The cart's line of `product`. */
const line = (product: string) => within(screen.getByTestId(`cart-line-${product}`));

/** The text of the element with the test id `testId`. */
const text = (testId: string) => screen.getByTestId(testId).textContent;

Given("a cart with:", (_world, { docString }) => {
  renderInShop(<Cart lines={JSON.parse(docString?.content ?? "[]")} />);
});

When("I change the quantity of {string} to {int}", async ({ user }, product, quantity) => {
  const input = line(product).getByTestId("cart-line-quantity");
  await user.clear(input);
  await user.type(input, String(quantity));
  await user.tab();
});

When("I remove {string}", async ({ user }, product) => {
  await user.click(line(product).getByTestId("cart-line-remove"));
});

Then("the subtotal is {}", (_world, price) => {
  expect(text("cart-subtotal")).toBe(price);
});

Then("shipping is {}", (_world, price) => {
  expect(text("cart-shipping")).toBe(price);
});

Then("the total is {}", (_world, price) => {
  expect(text("cart-total")).toBe(price);
});

Then("the cart has {int} item(s)", (_world, count) => {
  expect(text("cart-title")).toBe(`My cart (${String(count)} ${count === 1 ? "item" : "items"})`);
});

Then("the cart is empty", () => {
  expect(screen.queryByTestId("cart-empty")).not.toBeNull();
});
