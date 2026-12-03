// The runtime's own errors (`RuntimeError`): its sentence (what's wrong, then what to do), a reason
// someone else wrote on the lines after it (a parser's, cucumber's), nothing of a host's in it (no
// prefix, no indent: a host words it as its own, `@lotun/vitest-cucumber`'s `src/utils/errors.ts`),
// and what a host needs to show it: its kind (a user's mistake or a bug of
// the runtime's), the places in the user's files it's about, the user's call's recorded stack, its
// cause. Its own `stack` is where the runtime made it (a bug's report). Anywhere.

/** A place in the user's files (`path:line[:column]` from the project's root), and what's there. */
export interface Place {
  place: string;
  /** What's at the place: a support code call's method (`Given`, `world`, `setWorldConstructor`). */
  what?: string;
}

export interface RuntimeErrorOptions {
  /** `"internal"`: a bug of the runtime's. Default: `"user"`, the user's mistake. */
  kind?: "user" | "internal";
  /** The places it's about, in order (a call's own first, else as they were made). */
  at?: readonly Place[];
  /** The stack of the user's call it's about (`SupportCall["stack"]`, its first frame the call). */
  callStack?: string;
  cause?: unknown;
}

/** The runtime's error: its sentence and what a host needs to show it (`RuntimeErrorOptions`). */
export class RuntimeError extends Error {
  override name = "RuntimeError";
  readonly kind: "user" | "internal";
  readonly at: readonly Place[];
  readonly callStack: string | undefined;

  constructor(
    message: string,
    { kind = "user", at = [], callStack, cause }: RuntimeErrorOptions = {},
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.kind = kind;
    this.at = at;
    this.callStack = callStack;
  }
}
