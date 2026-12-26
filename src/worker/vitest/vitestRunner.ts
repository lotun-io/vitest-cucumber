// Vitest's runner, kept for what the plugin reads and writes on it: its config as Vitest's own hooks
// and tests read it (`./limits.ts`), and the slot of the running call's deadline
// (`./callDeadline.ts`). Vitest exports no way to it, so the plugin's setup file
// (`../node/setupFile.ts`, `../browser/setupFile.ts`) wraps `TestRunner.prototype.onBeforeRunSuite`,
// a documented runner method, called before each suite, a file's first (before its `beforeAll`): it
// keeps its `this`, everything passed through. The page's runner calls it too (`super`). Once per
// worker, under a registered symbol on `TestRunner` (`isolate: false` runs the setup file again, a
// worker may have two copies of the plugin). Vitest's hosts only.
import { TestRunner } from "vitest";
import { pluginError } from "../../utils/errors.ts";
import type { CallDeadline } from "./callDeadline.ts";

/** A Vitest tag as the worker's config has it, what a timeout needs of it. */
export interface VitestTag {
  name: string;
  timeout?: number | undefined;
  priority?: number | undefined;
}

/** What the plugin uses of Vitest's runner. */
export interface VitestRunner {
  config: { hookTimeout: number; testTimeout: number; tags?: VitestTag[] };
  /** The running call's deadline, which the page's actions read (undocumented). */
  _deadline?: CallDeadline | undefined;
}

const key = Symbol.for("@lotun/vitest-cucumber.runner");
const kept = TestRunner as unknown as {
  [key]?: { runner?: VitestRunner };
  prototype: { onBeforeRunSuite?: (...args: unknown[]) => unknown };
};

/** Keeps the runner as Vitest runs a file (for the setup file). */
export const keepVitestRunner = () => {
  if (kept[key]) {
    return;
  }
  const holder: { runner?: VitestRunner } = {};
  kept[key] = holder;
  const own = kept.prototype.onBeforeRunSuite;
  kept.prototype.onBeforeRunSuite = function (this: unknown, ...args) {
    holder.runner = this as VitestRunner;
    return own?.apply(this, args);
  };
};

/** The worker's runner, once a file runs. */
export const vitestRunner = (): VitestRunner => {
  const runner = kept[key]?.runner;
  if (!runner) {
    throw pluginError(
      "Vitest's runner isn't known, a custom runner (Vitest's runner option) should extend Vitest's TestRunner",
    );
  }
  return runner;
};
