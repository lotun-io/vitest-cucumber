// The cart's steps: Chakra UI's cart (`src/components/Cart.tsx`) rendered in the page itself
// (Vitest's browser mode), used as Vitest's own browser tests do (`page`, `userEvent`,
// `expect.element`).
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { Cart } from "../../../src/components/Cart.tsx";
import { renderInShop } from "../render.tsx";

/** The cart's line of `product`. */
const line = (product: string) => page.getByRole("listitem", { name: product });

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (label: string) =>
  page.getByText(label, { exact: true }).element().nextElementSibling?.textContent;

Given("a cart with:", async (_world, { docString }) => {
  await renderInShop(<Cart lines={JSON.parse(docString?.content ?? "[]")} />);
});

When("I change the quantity of {string} to {int}", async (_world, product, quantity) => {
  const input = line(product).getByRole("spinbutton", { name: "Quantity" });
  await userEvent.clear(input);
  await userEvent.type(input, String(quantity));
  await userEvent.tab();
});

When("I remove {string}", async (_world, product) => {
  await line(product).getByRole("button", { name: "Remove" }).click();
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

Then("the cart has {int} item(s)", async (_world, count) => {
  await expect
    .element(page.getByText(`My cart (${String(count)} ${count === 1 ? "item" : "items"})`))
    .toBeVisible();
});

Then("the cart is empty", async () => {
  await expect.element(page.getByText("Your cart is empty")).toBeVisible();
});
