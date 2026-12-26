import { createExtension } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { story } from "./story.ts";

/** The text of the element with the test id `testId`. */
const text = ({ canvas }: StoryContext, testId: string) =>
  canvas.getByTestId(testId).textContent;

export const cart = createExtension((eb) =>
  eb
    .extend({ story })
    // Its World is the story's: `world.story`.
    .world(({ extensions }) => extensions.story)
    .define(({ When, Then }) => {
      When(
        "I change the quantity of {string} to {int}",
        async ({ world }, product, quantity) => {
          const { canvas, userEvent } = world.story;
          const line = within(canvas.getByTestId(`cart-line-${product}`));
          const input = line.getByTestId("cart-line-quantity");
          await userEvent.clear(input);
          await userEvent.type(input, String(quantity));
          await userEvent.tab();
        },
      );

      Then("the subtotal is {}", async ({ world }, price) => {
        await expect(text(world.story, "cart-subtotal")).toBe(price);
      });

      Then("shipping is {}", async ({ world }, price) => {
        await expect(text(world.story, "cart-shipping")).toBe(price);
      });

      Then("the total is {}", async ({ world }, price) => {
        await expect(text(world.story, "cart-total")).toBe(price);
      });
    }),
);
