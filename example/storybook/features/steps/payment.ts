// The payment's steps (`features/payment/`): through the running story, as a user would pay.
import { type DataTable, Then, When } from "@cucumber/cucumber";
import { expect, type Mock } from "storybook/test";
import type { StoryWorld } from "../support/world.ts";

const field = (world: StoryWorld, label: string) =>
  world.story.canvas.getByRole("textbox", { name: label });

const fill = async (world: StoryWorld, label: string, value: string) => {
  const { userEvent } = world.story;
  await userEvent.clear(field(world, label));
  if (value !== "") {
    await userEvent.type(field(world, label), value);
  }
};

When("I fill in the card:", async (world: StoryWorld, table: DataTable) => {
  for (const [label, value] of Object.entries(table.rowsHash())) {
    await fill(world, label, value);
  }
});

When(
  "I change the {string} to {string}",
  async (world: StoryWorld, label: string, value: string) => {
    await fill(world, label, value);
  },
);

When("I choose PayPal", async (world: StoryWorld) => {
  await world.story.userEvent.click(world.story.canvas.getByRole("radio", { name: "PayPal" }));
});

Then(
  "the {string} shows {string}",
  async (world: StoryWorld, label: string, error: string) => {
    await expect(field(world, label)).toHaveAccessibleDescription(error);
  },
);

Then("I don't see the {string}", async (world: StoryWorld, label: string) => {
  await expect(world.story.canvas.queryByRole("textbox", { name: label })).toBeNull();
});

Then("it was paid by the card ending {int}", async (world: StoryWorld, last4: number) => {
  await expect(world.story.args.onPay as Mock).toHaveBeenCalledWith({
    method: "card",
    last4: String(last4),
  });
});

Then("it was paid with PayPal", async (world: StoryWorld) => {
  await expect(world.story.args.onPay as Mock).toHaveBeenCalledWith({ method: "paypal" });
});

Then("nothing was paid", async (world: StoryWorld) => {
  await expect(world.story.args.onPay as Mock).not.toHaveBeenCalled();
});
