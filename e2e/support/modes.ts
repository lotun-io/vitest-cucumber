// The e2e scenarios' modes (`in <mode> mode`): what runs the tests, in which browser engine.

/**
 * A run's mode, its host and its engine: node, browser mode (`browser`), or Storybook's story tests
 * (`storybook`: the feature files as stories, `./storybookProject.ts`), each browser's in Chromium,
 * or in the engine its name ends with (`browser-firefox`, `storybook-webkit`, …: only where the
 * engines differ in what the plugin reads). Storybook's preview isn't a mode: its scenarios build
 * it and read it (`../steps/storybook.ts`), in Chromium.
 */
export const modeParts = {
  node: { host: "node", engine: "chromium" },
  browser: { host: "browser", engine: "chromium" },
  "browser-firefox": { host: "browser", engine: "firefox" },
  "browser-webkit": { host: "browser", engine: "webkit" },
  storybook: { host: "storybook", engine: "chromium" },
  "storybook-firefox": { host: "storybook", engine: "firefox" },
  "storybook-webkit": { host: "storybook", engine: "webkit" },
} as const;
export type Mode = keyof typeof modeParts;
export type Host = (typeof modeParts)[Mode]["host"];
export type Engine = (typeof modeParts)[Mode]["engine"];

/** Whether `mode` names a mode. */
export const isMode = (mode: string): mode is Mode =>
  Object.hasOwn(modeParts, mode);

/** What runs `mode`'s tests: node, browser mode or Storybook's story tests. */
export const hostOf = (mode: Mode): Host => modeParts[mode].host;

/** The browser engine of `mode` (node's: Chromium, unused). */
export const engineOf = (mode: Mode): Engine => modeParts[mode].engine;
