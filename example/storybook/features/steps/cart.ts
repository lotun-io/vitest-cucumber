// The cart's steps (`features/cart/`): through the running story, as a user would use it.
import { Then, When } from "@cucumber/cucumber";
import { expect, type Mock, within } from "storybook/test";
import type { StoryWorld } from "../support/world.ts";

/** The cart's line of `product`. */
const line = (world: StoryWorld, product: string) =>
  within(world.story.canvas.getByRole("listitem", { name: product }));

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (world: StoryWorld, label: string) =>
  world.story.canvas.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

When(
  "I change the quantity of {string} to {int}",
  async (world: StoryWorld, product: string, quantity: number) => {
    const { userEvent } = world.story;
    const input = line(world, product).getByRole("spinbutton", { name: "Quantity" });
    await userEvent.clear(input);
    await userEvent.type(input, String(quantity));
    await userEvent.tab();
  },
);

When("I remove {string}", async (world: StoryWorld, product: string) => {
  await world.story.userEvent.click(line(world, product).getByRole("button", { name: "Remove" }));
});

Then("the subtotal is {}", async (world: StoryWorld, price: string) => {
  await expect(amount(world, "Subtotal")).toBe(price);
});

Then("shipping is {}", async (world: StoryWorld, price: string) => {
  await expect(amount(world, "Shipping")).toBe(price);
});

Then("the total is {}", async (world: StoryWorld, price: string) => {
  await expect(amount(world, "Total")).toBe(price);
});

Then("the cart has {int} item(s)", async (world: StoryWorld, count: number) => {
  await expect(
    world.story.canvas.getByText(`My cart (${String(count)} ${count === 1 ? "item" : "items"})`),
  ).toBeInTheDocument();
});

Then("the cart is empty", async (world: StoryWorld) => {
  await expect(world.story.canvas.getByText("Your cart is empty")).toBeInTheDocument();
});

Then("the {string} button is disabled", async (world: StoryWorld, name: string) => {
  await expect(world.story.canvas.getByRole("button", { name })).toBeDisabled();
});

Then("the cart was checked out with:", async (world: StoryWorld, json: string) => {
  const lines: object[] = JSON.parse(json);
  await expect(world.story.args.onCheckout as Mock).toHaveBeenCalledWith(
    lines.map((line) => expect.objectContaining(line)),
  );
});
