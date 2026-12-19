import path from "node:path";
import { expect, test } from "vitest";
import { mergeConfig, type Plugin } from "vitest/config";
import { createPlugin } from "../createPlugin.ts";
import type { PluginExtension } from "../extension.ts";
import type { FrameFilter } from "../frames.ts";

const root = path.resolve(import.meta.dirname, "../../../..");

/** An extension of the plugin (Storybook's story tests'), its folder its own frames'. */
const extension: PluginExtension = {
  packageName: "@lotun/storybook-cucumber",
  folder: path.join(root, "packages", "storybook-cucumber"),
  setUp: () => ({ featureModule: () => Promise.resolve({ code: "" }) }),
};

/** A user's frame, the plugin's own, the extension's. */
const frames = [
  path.join(root, "features", "support", "steps.ts"),
  path.join(root, "src", "worker", "platform", "featureRunner.ts"),
  path.join(extension.folder, "src", "worker", "feature.ts"),
].map((file) => ({ file, line: 1, column: 1, method: "" }));

/**
 * A project's stack filter with `plugins` in it, as Vite makes it: each one's `config` hook in
 * order, given the config so far, then each one's `configResolved`.
 */
const filterOf = (
  plugins: Plugin[],
  onStackTrace?: FrameFilter,
): FrameFilter => {
  let config = mergeConfig({}, { test: { onStackTrace } });
  for (const plugin of plugins) {
    const hook = plugin.config as (config: object) => object;
    config = mergeConfig(config, hook(config));
  }
  for (const plugin of plugins) {
    const hook = plugin.configResolved as (config: object) => void;
    hook({ root, plugins });
  }
  return (config as { test: { onStackTrace: FrameFilter } }).test.onStackTrace;
};

/** The plugin's own instance (`createPlugin`'s first plugin). */
const instanceOf = (...args: Parameters<typeof createPlugin>): Plugin => {
  const [instance] = createPlugin(...args);
  if (!instance) {
    throw new Error("no instance");
  }
  return instance;
};

const kept = (filter: FrameFilter) => {
  const error: Parameters<FrameFilter>[0] = {
    name: "Error",
    message: "a step failed",
  };
  return frames.map((frame) => filter(error, frame) !== false);
};

test("an inherited `cucumber()` that steps aside for an extension's applies none of its options: the extension's `backtrace` holds", () => {
  const plain = instanceOf({ import: [], backtrace: false });
  const extended = instanceOf({ import: [], backtrace: true }, extension);
  expect(kept(filterOf([plain, extended]))).toEqual([true, true, true]);
});

test("the extension's own frames cut as its own instance cuts them, whatever the inherited one says", () => {
  const plain = instanceOf({ import: [], backtrace: true });
  const extended = instanceOf({ import: [], backtrace: false }, extension);
  // An error whose first frame is the user's: every internal frame from the first one on cut.
  expect(kept(filterOf([plain, extended]))).toEqual([true, false, false]);
});

test("the user's own `onStackTrace` still applies through an instance that steps aside", () => {
  const plain = instanceOf({ import: [], backtrace: false });
  const extended = instanceOf({ import: [], backtrace: true }, extension);
  const filter = filterOf([plain, extended], (_, frame) =>
    frame.file.endsWith("steps.ts") ? false : undefined,
  );
  expect(kept(filter)).toEqual([false, true, true]);
});
