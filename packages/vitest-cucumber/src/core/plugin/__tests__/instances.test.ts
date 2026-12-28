import { expect, test } from "vitest";
import { type InstanceMark, markedApi, runsProject } from "../instances.ts";

const plain: InstanceMark = { owner: "cucumber()", extended: false };
const addon: InstanceMark = {
  owner: "@lotun/storybook-cucumber",
  extended: true,
};
/** A project's resolved plugins: the instances marked, others among them. */
const pluginsOf = (...marks: InstanceMark[]) => [
  { name: "vite:other" },
  { name: "other-api", api: { query: () => undefined } },
  ...marks.map((mark) => ({
    name: "@lotun/vitest-cucumber",
    api: markedApi(mark),
  })),
];

test("one instance in its project runs it, either kind", () => {
  expect(runsProject(plain, pluginsOf(plain))).toBe(true);
  expect(runsProject(addon, pluginsOf(addon))).toBe(true);
});

test("a plain instance and an extension's: the extension's runs the project, the plain one steps aside", () => {
  const plugins = pluginsOf(plain, addon);
  expect(runsProject(plain, plugins)).toBe(false);
  expect(runsProject(addon, plugins)).toBe(true);
});

test("an instance of another copy of the plugin is marked the same (a registered symbol)", () => {
  const otherCopy = {
    name: "@lotun/vitest-cucumber",
    api: { [Symbol.for("@lotun/vitest-cucumber:instance")]: addon },
  };
  expect(runsProject(plain, [...pluginsOf(plain), otherCopy])).toBe(false);
});

test("two instances of one kind: the plugin's error, naming who added each", () => {
  expect(() => runsProject(plain, pluginsOf(plain, plain))).toThrow(
    "the plugin is added 2 times to this project (cucumber(), cucumber()): keep one",
  );
  expect(() => runsProject(addon, pluginsOf(plain, addon, addon))).toThrow(
    "the plugin is added 2 times to this project (@lotun/storybook-cucumber, @lotun/storybook-cucumber): keep one",
  );
});
