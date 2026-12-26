// The cart's steps (`features/cart/`): through the running story, as a user would use it.
import { createExtension } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { expect, type Mock, within } from "storybook/test";
import { story } from "./story.ts";

/** The cart's line of `product`. */
const line = (story: StoryContext, product: string) =>
  within(story.canvas.getByTestId(`cart-line-${product}`));

/** The text of the element with the test id `testId`. */
const text = (story: StoryContext, testId: string) => story.canvas.getByTestId(testId).textContent;

export const cart = createExtension((eb) =>
  eb
    // Its World is the story's: `world.story`.
    .extend({ story })
    .world(({ extensions }) => extensions.story)
    .define(({ When, Then }) => {
      // One object first, the scenario's World and the step's data, then the step's arguments.
      When("I change the quantity of {string} to {int}", async ({ world }, product, quantity) => {
        const { userEvent } = world.story;
        const input = line(world.story, product).getByTestId("cart-line-quantity");
        await userEvent.clear(input);
        await userEvent.type(input, String(quantity));
        await userEvent.tab();
      });

      When("I remove {string}", async ({ world }, product) => {
        await world.story.userEvent.click(
          line(world.story, product).getByTestId("cart-line-remove"),
        );
      });

      Then("the subtotal is {}", async ({ world }, price) => {
        await expect(text(world.story, "cart-subtotal")).toBe(price);
      });

      Then("shipping is {}", async ({ world }, price) => {
        await expect(text(world.story, "cart-shipping")).toBe(price);
      });

      Then("the total is {}", async ({ world }, price) => {
        await expect(text(world.story, "cart-total")).toBe(price);
      });

      Then("the cart has {int} item(s)", async ({ world }, count) => {
        await expect(text(world.story, "cart-title")).toBe(
          `My cart (${String(count)} ${count === 1 ? "item" : "items"})`,
        );
      });

      Then("the cart is empty", async ({ world }) => {
        await expect(world.story.canvas.getByTestId("cart-empty")).toBeInTheDocument();
      });

      Then("the cart was checked out with:", async ({ world, docString }) => {
        const lines: object[] = JSON.parse(docString?.content ?? "[]");
        await expect(world.story.args.onCheckout as Mock).toHaveBeenCalledWith(
          lines.map((line) => expect.objectContaining(line)),
        );
      });
    }),
);
