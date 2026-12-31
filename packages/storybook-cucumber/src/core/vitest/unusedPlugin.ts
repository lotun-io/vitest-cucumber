// The warning of a `cucumber()` in the Storybook project's Vitest config, its own or inherited
// (`extends: true`): it steps aside for the addon's plugin (the plugin's `instances.ts`), its options
// not applied. Said as Vitest sets the project up (`./storyTests.ts`), so in runs from Storybook's UI
// too: their Vitest is Storybook's child, whose output it prints but for what starts in yellow, so no
// colors. Storybook's own build and dev server say nothing: the config they read is Vitest's too. Main only.
import { isPlainInstance } from "@lotun/vitest-cucumber/internal/core";
import path from "node:path";
import type { TestProject, Vitest } from "vitest/node";
import { packageName } from "../../utils/names.ts";

/** What to say of `project`'s `cucumber()`, nothing without one. */
export const unusedPluginWarning = (vitest: Vitest, project: TestProject) => {
  const { config } = project.vite;
  if (!config.plugins.some(isPlainInstance)) {
    return undefined;
  }
  // `extends: false`: no file is loaded for the project, the root's has it.
  const configFile = config.configFile ?? vitest.vite.config.configFile;
  const file = path.basename(configFile ?? "the Vitest config");
  return `[${packageName}] the "${config.test.name}" project runs with the addon's options from .storybook/main.ts,
the cucumber() in ${file} isn't used`;
};
