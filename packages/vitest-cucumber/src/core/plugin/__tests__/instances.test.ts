import { expect, test } from "vitest";
import {
  type InstanceMark,
  isPlainInstance,
  markedApi,
  runsProject,
} from "../instances.ts";

const plain: InstanceMark = { extended: false };
const addon: InstanceMark = { extended: true };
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

test("several plain instances: the last one runs the project, the others step aside", () => {
  const inherited = { ...plain };
  const own = { ...plain };
  const plugins = pluginsOf(inherited, own);
  expect(runsProject(inherited, plugins)).toBe(false);
  expect(runsProject(own, plugins)).toBe(true);
});

test("an extension's runs the project whatever comes after it, every plain one steps aside", () => {
  const after = { ...plain };
  const plugins = pluginsOf(plain, addon, after);
  expect(
    [plain, addon, after].map((mark) => runsProject(mark, plugins)),
  ).toEqual([false, true, false]);
});

test("a plain instance is told from an extension's and from any other plugin", () => {
  expect(pluginsOf(plain, addon).map(isPlainInstance)).toEqual([
    false,
    false,
    true,
    false,
  ]);
});
