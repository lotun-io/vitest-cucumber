// The cart's steps: Chakra UI's cart (`src/components/Cart.tsx`) rendered in the page itself
// (Vitest's browser mode), used as Vitest's own browser tests do (`page`, `userEvent`,
// `expect.element`).
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Cart } from "../../../src/components/Cart.tsx";
import { renderInShop } from "../render.tsx";

/** The cart's line of `product`. */
const line = (product: string) => page.getByTestId(`cart-line-${product}`);

/** The text of the element with the test id `testId`. */
const text = (testId: string) => page.getByTestId(testId).element().textContent;

Given("a cart with:", async (_world, { docString }) => {
  await renderInShop(<Cart lines={JSON.parse(docString?.content ?? "[]")} />);
});

When("I change the quantity of {string} to {int}", async (_world, product, quantity) => {
  const input = line(product).getByTestId("cart-line-quantity");
  await userEvent.clear(input);
  await userEvent.type(input, String(quantity));
  await userEvent.tab();
});

When("I remove {string}", async (_world, product) => {
  await line(product).getByTestId("cart-line-remove").click();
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

Then("the cart is empty", async () => {
  await expect.element(page.getByTestId("cart-empty")).toBeVisible();
});
