// A scenario's Vitest config, the default one: the plugin with the scenario's options, in a mode
// (node, browser mode's or Storybook's, in a browser engine). A scenario may write its own instead
// (see `../steps/files.ts`): in a mode, the mode decides its browser (`./config.ts`'s `inMode`).
import { inject } from "vitest";
import type {} from "./chromium.ts";
import { writeConfig, writeModeWrapper } from "./config.ts";
import {
  engineOf,
  hostOf,
  isMode,
  modeParts,
  type Engine,
  type Mode,
} from "./modes.ts";
import { useStorybookProject } from "./storybookProject.ts";
import type { E2EWorld } from "./world.ts";

export const CONFIG = "vitest.config.ts";

/** The plugin in a config's code, with the scenario's options (JSON). */
const pluginsCode = (options: E2EWorld["pluginOptions"]) =>
  `cucumber(${JSON.stringify({ import: ["features/**/*.ts"], ...options })}),`;

/**
 * The Playwright provider of a config's `browser`: Chromium is the run's shared one
 * (`./chromium.ts`), connected to; Firefox and WebKit, launched by the scenario's Vitest.
 */
const providerCode = (browser: Engine) =>
  browser === "chromium"
    ? `playwright({ connectOptions: { wsEndpoint: ${JSON.stringify(inject("e2eChromium"))} } })`
    : "playwright()";

/**
 * A scenario's default Vitest config: the plugin with its options, in `mode`. Each default config is
 * a function (`defineConfig(() => …)`), its plugins made per Vitest: Node keeps a config module
 * loaded for good, and a plugin instance that keeps its Vitest (Storybook's addon does) would keep
 * every scenario's Vitest alive in the worker.
 */
export const defaultConfig = (
  options: E2EWorld["pluginOptions"],
  mode: Mode,
) => {
  const browser = engineOf(mode);
  const host = hostOf(mode);
  return `import { cucumber } from "@lotun/vitest-cucumber";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [
    ${pluginsCode(options)}
  ],
  test: {
    // One worker or page per run: a scenario's files run in turn (its own options may say otherwise).
    maxWorkers: 1,
    include: ["features/**/*.feature", "features/**/*.feature.md"],
    browser: {
      enabled: ${host !== "node"},
      headless: true,
      provider: ${host === "node" ? "playwright()" : providerCode(browser)},
      instances: [{ browser: "${browser}" }],
      screenshotFailures: false,
    },
  },
}));
`;
};

/**
 * The default config of a Storybook project (a `storybook` mode, in `engine`): the addon's Vitest
 * project, without `cucumber()` (the plugin comes from its addon entry in `.storybook/main.ts`,
 * with the scenario's options: see `./storybookProject.ts`).
 */
export const defaultStorybookConfig = (
  engine: Engine,
) => `import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [
    react(),
    storybookTest({ configDir: path.join(import.meta.dirname, ".storybook") }),
  ],
  resolve: { dedupe: ["react", "react-dom"] },
  test: {
    // One page per run (as \`defaultConfig\`).
    maxWorkers: 1,
    // As the addon disables it: attachments' data, as node and browser mode have them.
    api: { allowWrite: true },
    browser: {
      enabled: true,
      headless: true,
      provider: ${providerCode(engine)},
      instances: [{ browser: "${engine}" }],
      screenshotFailures: false,
    },
  },
}));
`;

/**
 * The default config in `mode` (see `defaultConfig`); the scenario's own config, if it has one, in
 * `mode`: its browser the mode's (`./config.ts`'s `inMode`), in a Storybook mode its projects with
 * the plugin the addon's (`asStorybook`).
 */
export async function writeDefaultConfig(this: E2EWorld, mode: string) {
  if (!isMode(mode)) {
    throw new Error(
      `Unknown mode "${mode}": ${Object.keys(modeParts).join(", ")}`,
    );
  }
  this.mode = mode;
  const host = hostOf(mode);
  if (host === "storybook") {
    await useStorybookProject.call(this);
  }
  if (this.ownConfig) {
    await writeModeWrapper(this, CONFIG, modeParts[mode]);
    return;
  }
  if (host === "storybook") {
    await writeConfig(this, CONFIG, defaultStorybookConfig(engineOf(mode)));
    return;
  }
  await writeConfig(this, CONFIG, defaultConfig(this.pluginOptions, this.mode));
}
