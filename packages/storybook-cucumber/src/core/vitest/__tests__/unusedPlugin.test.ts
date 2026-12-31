import { createPlugin } from "@lotun/vitest-cucumber/internal/core";
import { expect, test } from "vitest";
import type { TestProject, Vitest } from "vitest/node";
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

/** What's said of a project with `plugins`, of `configFile` (none: `extends: false`), the root's `vitest.config.ts`. */
const warningOf = (plugins: object[], configFile?: string) =>
  unusedPluginWarning(
    {
      vite: { config: { configFile: "/shop/vitest.config.ts" } },
    } as unknown as Vitest,
    {
      vite: { config: { plugins, configFile, test: { name: "storybook" } } },
    } as unknown as TestProject,
  );

test("a `cucumber()` next to the addon's plugin: the project and the config file named", () => {
  expect(warningOf([...plain, ...addon], "/shop/vite.config.ts")).toBe(
    `[@lotun/storybook-cucumber] the "storybook" project runs with the addon's options from .storybook/main.ts,\nthe cucumber() in vite.config.ts isn't used`,
  );
});

test("a project no config file is loaded for (`extends: false`): the root's named", () => {
  expect(warningOf([...plain, ...addon])).toContain(
    "the cucumber() in vitest.config.ts isn't used",
  );
});

test("the addon's plugin alone: nothing said", () => {
  expect(
    warningOf([{ name: "other" }, ...addon], "/shop/vite.config.ts"),
  ).toBeUndefined();
});
