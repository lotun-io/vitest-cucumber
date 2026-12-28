import { expect, test } from "vitest";
import { metaOf, storyOf } from "../feature.ts";

test("a story: as it is; a function story: its function its `render` too", () => {
  const story = { args: { label: "A" } };
  expect(storyOf(story)).toBe(story);
  const fn = Object.assign(() => null, { args: { label: "B" } });
  expect(storyOf(fn)).toEqual({ args: { label: "B" }, render: fn });
});

test("a factory story (CSF 4, `meta.story(…)`): its input", () => {
  const input = { args: { label: "A" } };
  expect(storyOf({ _tag: "Story", input })).toBe(input);
});

test("the meta: the module's default export, a factory meta's input; none, its first factory story's meta's input", () => {
  expect(metaOf({ default: { title: "A" } })).toEqual({ title: "A" });
  expect(metaOf({ default: { _tag: "Meta", input: { title: "B" } } })).toEqual({
    title: "B",
  });
  const meta = { _tag: "Meta", input: { title: "C" } };
  expect(metaOf({ Primary: { _tag: "Story", input: {}, meta } })).toEqual({
    title: "C",
  });
  expect(metaOf({})).toEqual({});
});

test("the meta: without the stories it selects, its play or its id", () => {
  const meta = {
    title: "Button",
    id: "my-button",
    component: "Button",
    includeStories: ["Primary"],
    excludeStories: /Data$/,
    play: async () => undefined,
  };
  expect(metaOf({ default: meta })).toEqual({
    title: "Button",
    component: "Button",
  });
});
