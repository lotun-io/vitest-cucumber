// Whether the Interactions panel holds the play (`../panelPauses.ts`), on a channel of the test's: what
// Storybook's instrumenter tells its panel.
import { addons } from "storybook/preview-api";
import { expect, test } from "vitest";
import { panelPauses } from "../panelPauses.ts";

test("held while a call waits and `next` may be clicked", async () => {
  const listeners = new Map<string, (state: unknown) => void>();
  addons.setChannel({
    on: (event: string, listener: (state: unknown) => void) => {
      listeners.set(event, listener);
    },
  } as unknown as Parameters<typeof addons.setChannel>[0]);
  const isPaused = panelPauses();
  expect(isPaused()).toBe(false);
  await addons.ready();
  const told = (next: boolean, pausedAt?: string) => {
    listeners.get("storybook/instrumenter/sync")?.({
      controlStates: { next },
      pausedAt,
      logItems: [],
    });
    return isPaused();
  };
  expect(told(true, "a-story [0] click")).toBe(true);
  // Its next call runs.
  expect(told(false)).toBe(false);
  expect(told(true, "a-story [1] click")).toBe(true);
  // Every call done, then the play ended.
  expect(told(true)).toBe(false);
  expect(told(false, "a-story [1] click")).toBe(false);
});
