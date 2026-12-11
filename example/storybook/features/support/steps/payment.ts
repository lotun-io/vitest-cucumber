// The payment's steps (`features/payment/`): through the running story, as a user would pay.
import { Then, When } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { expect, type Mock } from "storybook/test";

const field = (story: StoryContext, label: string) =>
  story.canvas.getByRole("textbox", { name: label });

const fill = async (story: StoryContext, label: string, value: string) => {
  await story.userEvent.clear(field(story, label));
  if (value !== "") {
    await story.userEvent.type(field(story, label), value);
  }
};

When("I fill in the card:", async (world, { dataTable }) => {
  for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
    await fill(world.story, label, value);
  }
});

When("I change the {string} to {string}", async (world, label, value) => {
  await fill(world.story, label, value);
});

When("I choose PayPal", async (world) => {
  await world.story.userEvent.click(world.story.canvas.getByRole("radio", { name: "PayPal" }));
});

Then("the {string} shows {string}", async (world, label, error) => {
  await expect(field(world.story, label)).toHaveAccessibleDescription(error);
});

Then("I don't see the {string}", async (world, label) => {
  await expect(world.story.canvas.queryByRole("textbox", { name: label })).toBeNull();
});

Then("it was paid by the card ending {int}", async (world, last4) => {
  await expect(world.story.args.onPay as Mock).toHaveBeenCalledWith({
    method: "card",
    last4: String(last4),
  });
});

Then("it was paid with PayPal", async (world) => {
  await expect(world.story.args.onPay as Mock).toHaveBeenCalledWith({ method: "paypal" });
});

Then("nothing was paid", async (world) => {
  await expect(world.story.args.onPay as Mock).not.toHaveBeenCalled();
});
