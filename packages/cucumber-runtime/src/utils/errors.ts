// The runtime's own errors, made as a host throws them: nothing of a host's in them (no prefix: a
// host adds its own to the top error, `@lotun/vitest-cucumber`'s `src/worker/errors/shownError.ts`),
// marked as the runtime's (`runtimeErrorKind`: a host tells them from the user's own errors, which
// pass the same way). Two kinds:
// - the user's mistake (`userError`, `userErrors`): its sentence (what's wrong, then what to do), its
//   frames the user's call's (its recorded stack: a host shows the call's code), none without one;
//   a list kind an `AggregateError` whatever its count (`userErrors`, no frames of its own), each
//   call a member with its own stack (`callError`: two calls' stacks are never one stack); a reason
//   someone else wrote (cucumber's, a parser's) its `cause`;
// - a bug of the runtime's (`RuntimeError`): its sentence, its own stack (where it broke).
// Only the top error is marked. Anywhere.

/** The mark of the runtime's errors (`Symbol.for`: a worker could load two copies of the runtime). */
const kindKey = Symbol.for("@lotun/cucumber-runtime:error");

/** `"user"`: the user's mistake; `"internal"`: a bug of the runtime's. */
export type RuntimeErrorKind = "user" | "internal";

/** `error`, marked as the runtime's of `kind` (not enumerable: never printed, never copied). */
const marked = <E extends Error>(error: E, kind: RuntimeErrorKind): E =>
  Object.defineProperty(error, kindKey, { value: kind });

/** The kind of the runtime's error `value` (`"user"`, `"internal"`); anything else, `undefined`. */
export const runtimeErrorKind = (
  value: unknown,
): RuntimeErrorKind | undefined =>
  value instanceof Error
    ? (Reflect.get(value, kindKey) as RuntimeErrorKind | undefined)
    : undefined;

/** A bug of the runtime's: its sentence, its own stack (where it broke). */
export class RuntimeError extends Error {
  override name = "RuntimeError";

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    marked(this, "internal");
  }
}

/** A V8 stack's header as a recorder captures it (`Error.captureStackTrace`: no message). */
const recordedHeader = "Error\n";

/**
 * An error `message` whose frames are a call's recorded `stack`: a V8 stack's under the error's own
 * first line (the recorded one, `Error`, replaced), a Firefox or Safari one's as they are (such a
 * stack has no header, and a header there would be read as a frame); none, no frames (`""`).
 */
export const callError = (message: string, stack = "", cause?: unknown) => {
  const error = new Error(message, cause === undefined ? undefined : { cause });
  error.stack = stack.startsWith(recordedHeader)
    ? `Error: ${message}\n${stack.slice(recordedHeader.length)}`
    : stack;
  return error;
};

/**
 * The user's mistake: `message`, its frames the call's recorded `stack` (`callError`), none
 * without one; `cause` a reason someone else wrote.
 */
export const userError = (
  message: string,
  { stack, cause }: { stack?: string; cause?: unknown } = {},
) => marked(callError(message, stack, cause), "user");

/**
 * The user's mistake that's a list (a list kind's, whatever its count): an `AggregateError` of
 * `members` (each with its own frames: `callError`), none of its own.
 */
export const userErrors = (message: string, members: readonly Error[]) =>
  marked(
    Object.assign(new AggregateError(members, message), { stack: "" }),
    "user",
  );
