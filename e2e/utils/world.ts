// The e2e steps' World and their functions' type (`../features/support/steps/run.ts` defines the
// support; each check's steps, `./expect/`, are defined on it).
import type { Support } from "@lotun/vitest-cucumber";
import type { Run } from "../features/support/harness.ts";
import type { PreviewRun } from "../features/support/storybookPreview.ts";
import type { Config } from "./cases.ts";

export interface World {
  /** The case's named config (none: the base one). */
  config: Config | undefined;
  /** The project's files, by path from its root. */
  files: Record<string, string>;
  /** Files written once its Vitest is running. */
  added: Record<string, string>;
  /** In a Storybook mode: its features without Storybook steps run on the empty stories' meta. */
  defaultLinks: boolean;
  /** The run, once it ran. */
  run: Run | undefined;
  /** Why Vitest didn't start (`StartFailed`'s message), if it didn't. */
  startError: string | undefined;
  /** The preview built or served, and read (Storybook's UI's modes), once it was. */
  preview: PreviewRun | undefined;
  /** What `storybook build` printed as it failed, if it did. */
  buildError: string | undefined;
  /** What `storybook dev`'s index answered as it failed, if it did. */
  indexError: string | undefined;
  /** Whether the project is served by `storybook dev` (a change saved goes to it, not to Vitest). */
  served: boolean;
  /** The story its checks read in a page kept open (`./expect/openStory.ts`), if any: its id. */
  keptOpen: string | undefined;
}

/** A new scenario's World. */
export const newWorld = (): World => ({
  config: undefined,
  files: {},
  added: {},
  defaultLinks: false,
  run: undefined,
  startError: undefined,
  preview: undefined,
  buildError: undefined,
  indexError: undefined,
  served: false,
  keptOpen: undefined,
});

/** The e2e steps' API. */
export type E2ESupport = Support<{ world: World }>;

/** The run, or the error of a check before it or of a Vitest that didn't start. */
export const runOf = ({ run, startError }: World) => {
  if (startError !== undefined) {
    throw new Error(`Vitest didn't start:\n${startError}`);
  }
  if (!run) {
    throw new Error("no run before this step (`When I run Vitest …`)");
  }
  return run;
};

/**
 * The preview built or served, or the error of a check before it, of a build that failed or of a
 * dev server's index that failed.
 */
export const previewOf = ({ preview, buildError, indexError }: World) => {
  if (buildError !== undefined) {
    throw new Error(`storybook build failed:\n${buildError}`);
  }
  if (indexError !== undefined) {
    throw new Error(`storybook dev's index failed:\n${indexError}`);
  }
  if (!preview) {
    throw new Error(
      "no preview before this step (`When I build its Storybook`, `When I start its Storybook dev server`)",
    );
  }
  return preview;
};

/** A check's failure: `message`, and what the run printed. */
export const checkFailed = (message: string, run: Run) =>
  new Error(`${message}\n\nthe run's output:\n${run.output}`);
