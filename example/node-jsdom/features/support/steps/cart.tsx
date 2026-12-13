// The cart's steps: Chakra UI's cart (`src/components/Cart.tsx`) rendered into jsdom's document and
// used as a user does, with Testing Library (`screen`, `world.user`).
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { screen, within } from "@testing-library/react";
import { expect } from "vitest";
import { Cart } from "../../../src/components/Cart.tsx";
import { renderInShop } from "../render.tsx";

/** The cart's line of `product`. */
const line = (product: string) => within(screen.getByRole("listitem", { name: product }));

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

Given("a cart with:", (_world, { docString }) => {
  renderInShop(<Cart lines={JSON.parse(docString?.content ?? "[]")} />);
});

When("I change the quantity of {string} to {int}", async ({ user }, product, quantity) => {
  const input = line(product).getByRole("spinbutton", { name: "Quantity" });
  await user.clear(input);
  await user.type(input, String(quantity));
  await user.tab();
});

When("I remove {string}", async ({ user }, product) => {
  await user.click(line(product).getByRole("button", { name: "Remove" }));
});

Then("the subtotal is {}", (_world, price) => {
  expect(amount("Subtotal")).toBe(price);
});

Then("shipping is {}", (_world, price) => {
  expect(amount("Shipping")).toBe(price);
});

Then("the total is {}", (_world, price) => {
  expect(amount("Total")).toBe(price);
});

Then("the cart has {int} item(s)", (_world, count) => {
  const heading = `My cart (${String(count)} ${count === 1 ? "item" : "items"})`;
  expect(screen.queryByText(heading)).not.toBeNull();
});

Then("the cart is empty", () => {
  expect(screen.queryByText("Your cart is empty")).not.toBeNull();
});
