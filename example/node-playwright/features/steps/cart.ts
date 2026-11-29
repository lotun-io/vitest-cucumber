// The steps drive the cart page from Node with Playwright (`world.page`), as an end-to-end test does.
import { Given, Then, When } from "@cucumber/cucumber";
import { expect } from "@playwright/test";
import { cartUrl } from "../support/cart.ts";
import type { PlaywrightWorld } from "../support/world.ts";

/** The cart's line of `product`. */
const line = (world: PlaywrightWorld, product: string) =>
  world.page.getByRole("listitem", { name: product });

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (world: PlaywrightWorld, label: string) =>
  world.page.locator(`dt:text-is("${label}") + dd`);

Given("a cart with:", async (world: PlaywrightWorld, lines: string) => {
  await world.page.goto(cartUrl(JSON.parse(lines)));
});

When(
  "I change the quantity of {string} to {int}",
  async (world: PlaywrightWorld, product: string, quantity: number) => {
    await line(world, product).getByRole("spinbutton", { name: "Quantity" }).fill(String(quantity));
  },
);

When("I remove {string}", async (world: PlaywrightWorld, product: string) => {
  await line(world, product).getByRole("button", { name: "Remove" }).click();
});

Then("the subtotal is {}", async (world: PlaywrightWorld, price: string) => {
  await expect(amount(world, "Subtotal")).toHaveText(price);
});

Then("shipping is {}", async (world: PlaywrightWorld, price: string) => {
  await expect(amount(world, "Shipping")).toHaveText(price);
});

Then("the total is {}", async (world: PlaywrightWorld, price: string) => {
  await expect(amount(world, "Total")).toHaveText(price);
});

Then("the cart has {int} item(s)", async (world: PlaywrightWorld, count: number) => {
  await expect(
    world.page.getByRole("heading", { name: `My cart (${String(count)} ${count === 1 ? "item" : "items"})` }),
  ).toBeVisible();
});

Then("the cart is empty", async (world: PlaywrightWorld) => {
  await expect(world.page.getByText("Your cart is empty")).toBeVisible();
});
