import { createExtension } from "@lotun/vitest-cucumber";
import { story } from "./story.ts";

export const payment = createExtension((eb) =>
  eb
    .extend({ story })
    // Its World is the story's: `world.story`.
    .world(({ extensions }) => extensions.story)
    .define(({ When }) => {
      When("I pay", async ({ world }) => {
        const { canvas, userEvent } = world.story;
        await userEvent.click(canvas.getByRole("button", { name: "Pay" }));
      });
    }),
);
