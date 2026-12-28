// The runtime's own error, one class (`RuntimeError`), made as a host throws it: nothing of a host's in
// it (no prefix: a host adds its own to the top error, `@lotun/vitest-cucumber`'s
// `src/worker/errors/shownError.ts`). A host tells it from the user's own errors, which pass the same
// way, by `instanceof`, then by its `kind`:
// - `"user"`, the user's mistake: its sentence (what's wrong, then what to do), its frames the user's
//   call's (its recorded `stack`: a host shows the call's code), none without one; a reason someone
//   else wrote (cucumber's, a parser's) its `cause`. A convention's reader throws it for a wrong call,
//   a host's too: the builder gives it the call's frames (`../runner/support/callErrors.ts`);
// - `"internal"`, a bug of the runtime's: its sentence, its own stack (where it broke);
// - `"timeout"`, a limit that ran out: which one (`timeout`), what ran (`definition`), its sentence of
//   the limit alone ("Step timed out in 50ms", no full stop: a host adds to it what it knows); its own
//   frames say nothing (it's made as the limit passes).
// Each prints as `Error`: no name of its own. `instanceof` asks a mark, not the class: a page can run
// two copies of the runtime (an installed step package Vite finds only once the page has started: its
// bundle imports the plugin at another URL, until the next run). Only the top error has it. Anywhere.
import type { CurrentDefinition } from "../types/around.ts";
import { errorKey } from "./names.ts";
import { withHeader } from "./stackFrames.ts";

/** Which limit ran out. */
export interface TimeoutDetails {
  /**
   * `"step"`, a step's; `"hook"`, a hook's (a global one's too), a maker's or a transformer's;
   * `"scenario"`, the time a scenario's functions share (`Timeouts`, `../types/run.ts`).
   */
  kind: "step" | "hook" | "scenario";
  /** Its milliseconds (`"scenario"`: all the time shared, not what was left of it). */
  milliseconds: number;
}

/** What an error of the runtime's is made with, besides its message. */
interface RuntimeErrorOptions {
  /**
   * `"user"`: the user's mistake; `"internal"`: a bug of the runtime's; `"timeout"`: a limit that ran
   * out.
   */
  kind: "user" | "internal" | "timeout";
  /** For `"user"`: the user's call's recorded stack, its frames the error's (none without one). */
  stack?: string | undefined;
  /** A reason someone else wrote. */
  cause?: unknown;
  /** The function it's about, if there is one: a timeout's, what ran. */
  definition?: CurrentDefinition | undefined;
  /** For `"timeout"`: which limit ran out. */
  timeout?: TimeoutDetails | undefined;
}

/** An error of the runtime's own, of `kind` (this file's header). */
export class RuntimeError extends Error {
  declare readonly kind: RuntimeErrorOptions["kind"];
  /** The function it's about, if there is one: a timeout's, what ran. */
  declare readonly definition: CurrentDefinition | undefined;
  /** A timeout's: which limit ran out. */
  declare readonly timeout: TimeoutDetails | undefined;

  constructor(
    message: string,
    { kind, stack = "", cause, definition, timeout }: RuntimeErrorOptions,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    // Not enumerable: never printed.
    Object.defineProperties(this, {
      [errorKey]: { value: true },
      kind: { value: kind },
      definition: { value: definition },
      timeout: { value: timeout },
    });
    if (kind === "user") {
      this.stack = withHeader(stack, `Error: ${message}`);
    }
  }

  static override [Symbol.hasInstance](value: unknown): value is RuntimeError {
    return value instanceof Error && Reflect.get(value, errorKey) === true;
  }
}
