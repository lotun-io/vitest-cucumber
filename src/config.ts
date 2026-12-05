// `@lotun/vitest-cucumber/config`: the plugin, for a project's Vitest config.
import type { Plugin } from "vitest/config";
import { createPlugin } from "./core/plugin/createPlugin.ts";
import type { CucumberOptions } from "./types/options.ts";

export type { CucumberOptions } from "./types/options.ts";

/** The plugin: feature files as Vitest tests (node mode's, or browser mode's in a browser project). */
export const cucumber = (options: CucumberOptions): Plugin[] => [
  createPlugin(options),
];
