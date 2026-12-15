import { expect, test } from "vitest";
import { getCurrentStory } from "../index.ts";
import { runStory } from "../story.ts";

test("no story running: undefined", () => {
  expect(getCurrentStory()).toBeUndefined();
});

test("while a story plays: its context, and none again once it's done", async () => {
  const context = {
    abortSignal: new AbortController().signal,
    id: "cart--empty",
    args: { label: "Pay" },
  };
  let seen: unknown;
  await runStory(context, () => {
    seen = getCurrentStory<typeof context>();
    return Promise.resolve();
  });
  expect(seen).toBe(context);
  expect(getCurrentStory()).toBeUndefined();
});
