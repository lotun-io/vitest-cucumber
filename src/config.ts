// `@lotun/vitest-cucumber/config`: the plugin, for a project's Vitest config.
import type { Plugin } from "vitest/config";
import { createNodePlugin } from "./core/nodePlugin.ts";
import type { CucumberOptions } from "./types/options.ts";

export type { CucumberOptions } from "./types/options.ts";

/** The plugin: feature files as Vitest tests. */
export const cucumber = (options: CucumberOptions): Plugin[] => [
  createNodePlugin(options),
];
