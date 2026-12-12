import { expect, test } from "vitest";
import { story } from "../index.ts";
import { runStory } from "../story.ts";

test("no story running: the addon's error, saying where story() works", () => {
  expect(() => story()).toThrow(
    "no story is running, story() works only in a scenario's step or hook",
  );
});

test("while a story plays: its context, and none again once it's done", async () => {
  const context = { id: "cart--empty", args: { label: "Pay" } };
  let seen: unknown;
  await runStory(context, () => {
    seen = story<typeof context>();
    return Promise.resolve();
  });
  expect(seen).toBe(context);
  expect(() => story()).toThrow("no story is running");
});
