// The runtime's own error, one class (`RuntimeError`), made as a host throws it: nothing of a host's in
// it (no prefix: a host adds its own to the top error, `@lotun/vitest-cucumber`'s
// `src/worker/errors/shownError.ts`). A host tells it from the user's own errors, which pass the same
// way, by `instanceof`, then by its `kind`:
// - `"user"`, the user's mistake: its sentence (what's wrong, then what to do), its frames the user's
//   call's (its recorded `stack`: a host shows the call's code), none without one; a reason someone
//   else wrote (cucumber's, a parser's) its `cause`. A convention's reader throws it for a wrong call,
//   a host's too: the builder gives it the call's frames (`../runner/support/callErrors.ts`). Named `Error`;
// - `"internal"`, a bug of the runtime's: its sentence, its own stack (where it broke);
// - `"timeout"`, a limit that ran out: cucumber's message, and what a host words its own of (`timeout`:
//   which limit, its milliseconds, what ran). Named `TimeoutError`; its own frames say nothing (it's
//   made as the limit passes).
// `instanceof` asks a mark, not the class: a worker could load two copies of the runtime. Only the
// top error has it. Anywhere.
import type { CurrentDefinition } from "../types/around.ts";
import { withHeader } from "./stackFrames.ts";

/** The mark of the runtime's errors (`Symbol.for`: every copy of the runtime's the same). */
const mark = Symbol.for("@lotun/cucumber-runtime:error");

/**
 * Which limit ran out: `"hook"`, a hook's (a global one's too), a maker's or a transformer's;
 * `"step"`, a step's; `"scenario"`, the time a scenario's functions share (`Timeouts`,
 * `../types/run.ts`).
 */
export type TimeoutLimit = "hook" | "step" | "scenario";

/** What ran out of its limit. */
export interface TimeoutDetails {
  /** The limit that ran out. */
  limit: TimeoutLimit;
  /** Its milliseconds (`"scenario"`: all the time shared, not what was left of it). */
  milliseconds: number;
  /** What ran. */
  definition: CurrentDefinition;
}

/** What an error of each kind is made with, besides its message. */
interface OptionsByKind {
  user: {
    /** The user's call's recorded stack: its frames the error's. */
    stack?: string | undefined;
    /** A reason someone else wrote. */
    cause?: unknown;
  };
  internal: { cause?: unknown };
  timeout: { timeout: TimeoutDetails };
}

/**
 * `"user"`: the user's mistake; `"internal"`: a bug of the runtime's; `"timeout"`: a limit that ran
 * out.
 */
export type RuntimeErrorKind = keyof OptionsByKind;

/** One of the runtime's errors, told apart by its `kind`. */
export type AnyRuntimeError = {
  [Kind in RuntimeErrorKind]: RuntimeError<Kind>;
}[RuntimeErrorKind];

/** Each kind's `name`, as it's printed. */
const names = {
  user: "Error",
  internal: "RuntimeError",
  timeout: "TimeoutError",
};

/** An error of the runtime's own, of `kind` (this file's header). */
export class RuntimeError<Kind extends RuntimeErrorKind> extends Error {
  declare readonly kind: Kind;
  /** A timeout's: what ran out of its limit. */
  declare readonly timeout: Kind extends "timeout" ? TimeoutDetails : undefined;

  constructor(
    message: string,
    options: { kind: Kind } & OptionsByKind[NoInfer<Kind>],
  );
  constructor(
    message: string,
    {
      kind,
      stack = "",
      cause,
      timeout,
    }: {
      kind: Kind;
      stack?: string;
      cause?: unknown;
      timeout?: TimeoutDetails;
    },
  ) {
    super(message, cause === undefined ? undefined : { cause });
    // Not enumerable: never printed.
    Object.defineProperties(this, {
      [mark]: { value: true },
      kind: { value: kind },
      timeout: { value: timeout },
    });
    if (kind === "user") {
      this.stack = withHeader(stack, `${names.user}: ${message}`);
    } else {
      this.name = names[kind];
    }
  }

  static override [Symbol.hasInstance](
    value: unknown,
  ): value is AnyRuntimeError {
    return value instanceof Error && Reflect.get(value, mark) === true;
  }
}
