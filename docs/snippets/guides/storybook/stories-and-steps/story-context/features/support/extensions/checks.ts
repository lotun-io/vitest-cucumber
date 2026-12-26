// What Guides › Storybook › Stories and steps says of `./story.ts` and `./payment.ts`, checked in story
// tests: not quoted. The World's story is Storybook's own context: its `args` the story's spies.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "storybook/test";
import { story } from "./story.ts";

export const checks = createExtension((eb) =>
  eb
    .extend({ story })
    .world(({ extensions }) => extensions.story)
    .define(({ Then }) => {
      Then("the story's onClick was called", async ({ world, signal }) => {
        await expect(world.story.args.onClick).toHaveBeenCalledOnce();
        await expect(signal.aborted).toBe(false);
      });
      Then("the button says {string}", async ({ world }, label) => {
        await expect(world.story.canvas.getByRole("button")).toHaveTextContent(
          label,
        );
      });
    }),
);
