// What Guides › Support code › World and context says of `./world.ts` ("In a Storybook
// project"), checked in story tests (Vitest runs the scenario): not quoted.
import { getCurrentStory } from "@lotun/storybook-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { expect } from "vitest";
import { support } from "./world.ts";

const { Then } = support;

Then("the World's signal is the story's, not aborted", (world) => {
  expect(world.signal).toBe(getCurrentStory<StoryContext>()?.abortSignal);
  expect(world.signal.aborted).toBe(false);
});
