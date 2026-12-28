// A feature's stories in the preview (`../feature.ts`): each one's last `beforeEach` is ours, whose cleanup
// Storybook waits for as it leaves the story.
import type { Feature } from "@lotun/vitest-cucumber/internal/platform";
import { expect, test } from "vitest";
import { previewFeature } from "../feature.ts";

test("a scenario's story: the one it runs on, our `beforeEach` after its own ones; that one untouched", async () => {
  const { storyOf } = previewFeature({} as Feature);
  const [one, two] = [() => undefined, () => undefined];
  for (const [own, before] of [
    [undefined, []],
    [one, [one]],
    [
      [one, two],
      [one, two],
    ],
  ]) {
    const story = { args: { label: "A" }, ...(own && { beforeEach: own }) };
    const input = { ...story };
    const made = storyOf(story) as {
      args: object;
      beforeEach: ((context: object) => () => Promise<void>)[];
    };
    expect(made.args).toBe(story.args);
    expect(made.beforeEach.slice(0, -1)).toEqual(before);
    expect(story).toEqual(input);
    // No scenario ran in it: nothing to wait for.
    const leave = made.beforeEach.at(-1)?.({
      abortSignal: new AbortController().signal,
    });
    await expect(leave?.()).resolves.toBeUndefined();
  }
});
