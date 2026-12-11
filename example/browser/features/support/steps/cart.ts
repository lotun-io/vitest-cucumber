// The steps run in the page itself (Vitest's browser mode): the cart is the page's, so they keep
// nothing on the World (no `defineSupport`: its first argument, unused). They use the page as
// Vitest's own browser tests do (`page`, `expect.element`).
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { page } from "vitest/browser";
import { renderCart } from "../../../src/cart.ts";

/** The cart's line of `product`. */
const line = (product: string) => page.getByRole("listitem", { name: product });

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (label: string) =>
  page.getByText(label, { exact: true }).element().nextElementSibling?.textContent;

Given("a cart with:", (_world, { docString }) => {
  renderCart(document.body, JSON.parse(docString ?? "[]"));
});

When("I change the quantity of {string} to {int}", async (_world, product, quantity) => {
  await line(product).getByRole("spinbutton", { name: "Quantity" }).fill(String(quantity));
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
    .element(page.getByRole("heading", { name: `My cart (${String(count)} ${count === 1 ? "item" : "items"})` }))
    .toBeVisible();
});

Then("the cart is empty", async () => {
  await expect.element(page.getByText("Your cart is empty")).toBeVisible();
});
