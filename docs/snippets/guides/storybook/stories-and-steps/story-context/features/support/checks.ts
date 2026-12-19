// What Guides › Storybook › Stories and steps says of `./world.ts` and `./steps/pay.ts`
// ("Storybook's story context"), checked in story tests: the Storybook steps and the check, not
// quoted. The World's story is Storybook's own context: its `args` the story's spies.
import { Given, Then } from "@lotun/vitest-cucumber";
import { expect } from "storybook/test";

Given("the stories of {storybook:storiesFile}", () => {});
Given("the {storybook:story} story", () => {});

Then("the story's onClick was called", async (world) => {
  await expect(world.story.args.onClick).toHaveBeenCalledOnce();
});
