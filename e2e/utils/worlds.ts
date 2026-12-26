// What the checks (`./expect/`) read of the e2e steps' Worlds (`../types/worlds.ts`), each the run's
// result or the error of a check before it; and a check's failure.
import type { Run } from "../types/results.ts";
import type { StorybookWorld, VitestWorld } from "../types/worlds.ts";

/** The run, or the error of a check before it or of a Vitest that didn't start. */
export const runOf = ({ run, startError }: VitestWorld) => {
  if (startError !== undefined) {
    throw new Error(`Vitest didn't start:\n${startError}`);
  }
  if (!run) {
    throw new Error("no run before this step (`When I run Vitest …`)");
  }
  return run;
};

/** The stories' results of a run from Storybook's UI, or the error of a check before it. */
export const storyResultsOf = ({ storyResults }: StorybookWorld) => {
  if (!storyResults) {
    throw new Error(
      "no run from Storybook's UI before this step (`When I run … from Storybook's UI`)",
    );
  }
  return storyResults;
};

/**
 * The preview built or served, or the error of a check before it, of a build that failed or of a
 * dev server's index that failed.
 */
export const previewOf = ({
  preview,
  buildError,
  indexError,
}: StorybookWorld) => {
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
