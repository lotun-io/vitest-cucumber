// The payment's steps (`features/payment/`): through the running story, as a user would pay.
import { createExtension } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { expect, type Mock } from "storybook/test";
import { story } from "./story.ts";

/** Each card field's test id, by its label (the features' words). */
const fieldIds: Record<string, string> = {
  "Name on card": "payment-name",
  "Card number": "payment-number",
  Expiry: "payment-expiry",
  CVC: "payment-cvc",
};

/** The test id of the field labelled `label`. */
const fieldId = (label: string) => {
  const id = fieldIds[label];
  if (id === undefined) {
    throw new Error(`No card field is labelled "${label}"`);
  }
  return id;
};

const field = (story: StoryContext, label: string) => story.canvas.getByTestId(fieldId(label));

const fill = async (story: StoryContext, label: string, value: string) => {
  await story.userEvent.clear(field(story, label));
  if (value !== "") {
    await story.userEvent.type(field(story, label), value);
  }
};

export const payment = createExtension((eb) =>
  eb
    // Its World is the story's: `world.story`.
    .extend({ story })
    .world(({ extensions }) => extensions.story)
    .define(({ Given, When, Then }) => {
      Given("a card:", async ({ world, dataTable }) => {
        for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
          await fill(world.story, label, value);
        }
      });

      When("its {string} is {string}", async ({ world }, label, value) => {
        await fill(world.story, label, value);
      });

      When("I pay by card", async ({ world }) => {
        const { canvas, userEvent } = world.story;
        await userEvent.click(canvas.getByTestId("payment-submit"));
      });

      When("I pay with PayPal", async ({ world }) => {
        const { canvas, userEvent } = world.story;
        await userEvent.click(canvas.getByTestId("payment-method-paypal"));
        await userEvent.click(canvas.getByTestId("payment-submit"));
      });

      Then("the {string} shows {string}", async ({ world }, label, error) => {
        await expect(field(world.story, label)).toHaveAccessibleDescription(error);
      });

      Then("it was paid by the card ending {int}", async ({ world }, last4) => {
        await expect(world.story.args.onPay as Mock).toHaveBeenCalledWith({
          method: "card",
          last4: String(last4),
        });
      });

      Then("it was paid with PayPal", async ({ world }) => {
        await expect(world.story.args.onPay as Mock).toHaveBeenCalledWith({ method: "paypal" });
      });

      Then("I can't pay by card", async ({ world }) => {
        await expect(world.story.canvas.getByTestId("payment-submit")).toBeDisabled();
      });
    }),
);
