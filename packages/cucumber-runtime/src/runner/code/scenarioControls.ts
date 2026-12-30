// What a step's or hook's code ends its scenario with: `skip` and `pending`, a pair of its own for each
// call, which its convention gives it (`Invocation`'s `scenario`: the plugin's; cucumber's code returns
// `"skipped"` or `"pending"`, `ConventionRules["returnsStatus"]`).
//
// - A call is kept, then throws an ordinary error (`scenario skipped`, its cause the reason), so the code
//   ends where it's called, its `finally` blocks run.
// - The first call decides how the code ends (`./userCode.ts` asks `said`), whatever it does then: its
//   error caught, wrapped, or another one thrown, the scenario is skipped all the same.
// - One that comes once its code ended is the user's mistake, at its line: a call nothing waited for, or
//   another step's `scenario`.
// - What either throws is the host's (`./transformedError.ts`), asked here: a late one's is in no result.
// Anywhere.
import type { InvocationScenario } from "../../types/convention.ts";
import { RuntimeError } from "../../utils/errors.ts";
import {
  type FailedOutcome,
  failureOf,
  stoppedOutcome,
} from "../results/failure.ts";
import { type ErrorOwner, transformedError } from "./transformedError.ts";

export interface ScenarioControls extends Pick<
  InvocationScenario,
  "skip" | "pending"
> {
  /** What its code's first call of the two stopped it with (its result's message the reason), if any. */
  said: () => FailedOutcome | undefined;
  /** Its code ended: a later call is an error. */
  end: () => void;
}

/** The two for one call of `owner`'s code. */
export const createScenarioControls = (owner: ErrorOwner): ScenarioControls => {
  let said: { error: unknown; outcome: FailedOutcome } | undefined;
  let over = false;
  const saying = (
    method: "skip" | "pending",
    stopped: "skipped" | "pending",
  ) => {
    const say = (reason?: string): never => {
      if (over) {
        const call = { stack: "" };
        Error.captureStackTrace(call, say);
        const error = new RuntimeError(
          `scenario.${method}() was called after its step or hook ended, await what calls it, and use the running step's or hook's own scenario`,
          { kind: "user", stack: call.stack },
        );
        throw transformedError({ error, value: error }, owner);
      }
      if (!said) {
        const error = new Error(
          `scenario ${stopped}`,
          reason === undefined ? undefined : { cause: reason },
        );
        Error.captureStackTrace(error, say);
        const given = transformedError({ error, value: error, stopped }, owner);
        said = {
          error: given,
          outcome: {
            ...stoppedOutcome(failureOf(given), stopped),
            text: reason ? { message: reason } : {},
          },
        };
      }
      throw said.error;
    };
    return say;
  };
  return {
    skip: saying("skip", "skipped"),
    pending: saying("pending", "pending"),
    said: () => said?.outcome,
    end: () => {
      over = true;
    },
  };
};
