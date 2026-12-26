// The cart's steps: the shop's cart (`app/`, Chakra UI's `src/components/Cart.tsx`) driven from
// Node with Playwright (`world.page`), as an end-to-end test does.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect, type Page } from "@playwright/test";
import { shop } from "./shop.ts";

/** The cart's line of `product`. */
const line = (page: Page, product: string) => page.getByTestId(`cart-line-${product}`);

export const cart = createExtension((eb) =>
  eb
    // Its World is the shop's.
    .extend({ shop })
    .world(({ extensions }) => extensions.shop)
    .define(({ Given, When, Then }) => {
      Given("a cart with:", async ({ world: { page }, docString }) => {
        await page.goto(
          `/cart?${new URLSearchParams({ lines: docString?.content ?? "[]" }).toString()}`,
        );
      });

      When(
        "I change the quantity of {string} to {int}",
        async ({ world: { page } }, product, quantity) => {
          await line(page, product).getByTestId("cart-line-quantity").fill(String(quantity));
        },
      );

      When("I remove {string}", async ({ world: { page } }, product) => {
        await line(page, product).getByTestId("cart-line-remove").click();
      });

      Then("the subtotal is {}", async ({ world: { page } }, price) => {
        await expect(page.getByTestId("cart-subtotal")).toHaveText(price);
      });

      Then("shipping is {}", async ({ world: { page } }, price) => {
        await expect(page.getByTestId("cart-shipping")).toHaveText(price);
      });

      Then("the total is {}", async ({ world: { page } }, price) => {
        await expect(page.getByTestId("cart-total")).toHaveText(price);
      });

      Then("the cart has {int} item(s)", async ({ world: { page } }, count) => {
        await expect(page.getByTestId("cart-title")).toHaveText(
          `My cart (${String(count)} ${count === 1 ? "item" : "items"})`,
        );
      });

      Then("the cart is empty", async ({ world: { page } }) => {
        await expect(page.getByTestId("cart-empty")).toBeVisible();
      });
    }),
);
