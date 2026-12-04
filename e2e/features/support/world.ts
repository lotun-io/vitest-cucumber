// The e2e steps' World and their functions' type (`../steps/run.ts` defines the support; each check's steps,
// `../../utils/expect/`, are defined on it).
import type { Support } from "@lotun/vitest-cucumber";
import type { Config } from "../../utils/cases.ts";
import type { Run } from "./harness.ts";

export interface World {
  /** The case's named config (none: the base one). */
  config: Config | undefined;
  /** The project's files, by path from its root. */
  files: Record<string, string>;
  /** Files written once its Vitest is running. */
  added: Record<string, string>;
  /** The run, once it ran. */
  run: Run | undefined;
  /** Why Vitest didn't start (`StartFailed`'s message), if it didn't. */
  startError: string | undefined;
}

/** A new scenario's World. */
export const newWorld = (): World => ({
  config: undefined,
  files: {},
  added: {},
  run: undefined,
  startError: undefined,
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

/** A check's failure: `message`, and what the run printed. */
export const checkFailed = (message: string, run: Run) =>
  new Error(`${message}\n\nthe run's output:\n${run.output}`);
