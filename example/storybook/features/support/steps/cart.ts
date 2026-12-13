// The cart's steps (`features/cart/`): through the running story, as a user would use it.
import { Then, When } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { expect, type Mock, within } from "storybook/test";

/** The cart's line of `product`. */
const line = (story: StoryContext, product: string) =>
  within(story.canvas.getByRole("listitem", { name: product }));

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (story: StoryContext, label: string) =>
  story.canvas.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

// Arrow functions: the scenario's World first, then the step's arguments, its doc string or table last.
When("I change the quantity of {string} to {int}", async (world, product, quantity) => {
  const { userEvent } = world.story;
  const input = line(world.story, product).getByRole("spinbutton", { name: "Quantity" });
  await userEvent.clear(input);
  await userEvent.type(input, String(quantity));
  await userEvent.tab();
});

When("I remove {string}", async (world, product) => {
  await world.story.userEvent.click(
    line(world.story, product).getByRole("button", { name: "Remove" }),
  );
});

Then("the subtotal is {}", async (world, price) => {
  await expect(amount(world.story, "Subtotal")).toBe(price);
});

Then("shipping is {}", async (world, price) => {
  await expect(amount(world.story, "Shipping")).toBe(price);
});

Then("the total is {}", async (world, price) => {
  await expect(amount(world.story, "Total")).toBe(price);
});

Then("the cart has {int} item(s)", async (world, count) => {
  await expect(
    world.story.canvas.getByText(`My cart (${String(count)} ${count === 1 ? "item" : "items"})`),
  ).toBeInTheDocument();
});

Then("the cart is empty", async (world) => {
  await expect(world.story.canvas.getByText("Your cart is empty")).toBeInTheDocument();
});

Then("the {string} button is disabled", async (world, name) => {
  await expect(world.story.canvas.getByRole("button", { name })).toBeDisabled();
});

Then("the cart was checked out with:", async (world, { docString }) => {
  const lines: object[] = JSON.parse(docString?.content ?? "[]");
  await expect(world.story.args.onCheckout as Mock).toHaveBeenCalledWith(
    lines.map((line) => expect.objectContaining(line)),
  );
});
