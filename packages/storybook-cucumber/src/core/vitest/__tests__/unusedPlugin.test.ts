import { createPlugin } from "@lotun/vitest-cucumber/internal/core";
import { expect, test } from "vitest";
import type { TestProject } from "vitest/node";
import { unusedPluginWarning } from "../unusedPlugin.ts";

const plain = createPlugin({ import: [] });
const addon = createPlugin(
  { import: [] },
  {
    packageName: "@lotun/storybook-cucumber",
    folder: "/addon",
    setUp: () => ({ featureModule: () => Promise.resolve({ code: "" }) }),
  },
);

/** What's said of a project with `plugins`. */
const warningOf = (plugins: object[]) =>
  unusedPluginWarning({
    vite: { config: { plugins, test: { name: "storybook" } } },
  } as unknown as TestProject);

test("a `cucumber()` next to the addon's plugin: the project named", () => {
  expect(warningOf([...plain, ...addon])).toBe(
    `[@lotun/storybook-cucumber] the "storybook" project runs with the addon's options from .storybook/main.ts,\nthe project's own cucumber() isn't used`,
  );
});

test("the addon's plugin alone: nothing said", () => {
  expect(warningOf([{ name: "other" }, ...addon])).toBeUndefined();
});
