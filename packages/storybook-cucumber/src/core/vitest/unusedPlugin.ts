// The warning of a `cucumber()` in the Storybook project's Vitest config, its own or inherited
// (`extends: true`), or added by `main.ts`'s `viteFinal`: which one isn't known, so no file is named.
// It steps aside for the addon's plugin (the plugin's `instances.ts`), its options not applied. Said
// as Vitest sets the project up (`./storyTests.ts`), so in runs from Storybook's UI too: their Vitest
// is Storybook's child, whose output it prints but for what starts in yellow, so no colors.
// Storybook's own build and dev server say nothing: the config they read is Vitest's too. Main only.
import { isPlainInstance } from "@lotun/vitest-cucumber/internal/core";
import type { TestProject } from "vitest/node";
import { packageName } from "../../utils/names.ts";

/** What to say of `project`'s `cucumber()`, nothing without one. */
export const unusedPluginWarning = (project: TestProject) => {
  const { config } = project.vite;
  if (!config.plugins.some(isPlainInstance)) {
    return undefined;
  }
  return `[${packageName}] the "${config.test.name}" project runs with the addon's options from .storybook/main.ts,
the project's own cucumber() isn't used`;
};
