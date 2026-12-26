// The errors of the support code's calls (`./supportCalls.ts`, `./supportCode.ts`). A refused call is
// the user's error at the call: its frames the call's recorded stack, cucumber's own error, for a
// definition it refuses, its cause, without its frames. What a convention's rule throws as it reads
// a call (`readBy`): the user's error gets the call's frames; the runtime's own bug passes; anything
// else is a bug of the rule's, named, its cause what was thrown. Anywhere.
import type { SupportCall } from "../../types/supportCode.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { withHeader } from "../../utils/stackFrames.ts";

/** A call, as its errors tell it. */
export interface CallPlace {
  method: string;
  /** Its recorded stack. */
  stack: SupportCall["stack"];
  /** What it defines, as its refusal names it, where that isn't its method: `parameter type {price}`. */
  defines?: string;
}

/** The user's error at `call`: `message`, its frames the call's. */
export const errorAt = (call: CallPlace, message: string, cause?: unknown) =>
  new RuntimeError(message, { kind: "user", stack: call.stack, cause });

/**
 * What `convention`'s rule `rule` reads of `call` (`read`). What it throws: the
 * user's error at the call, its frames the call's (`withHeader`: none without a recorded stack);
 * the runtime's own bug as it is; anything else, the rule broke: a `RuntimeError` naming it, its
 * cause what was thrown.
 */
export const readBy = <T>(
  convention: string,
  rule: string,
  call: CallPlace,
  read: () => T,
): T => {
  try {
    return read();
  } catch (error) {
    if (error instanceof RuntimeError) {
      if (error.kind === "user") {
        error.stack = withHeader(
          call.stack ?? "",
          `${error.name}: ${error.message}`,
        );
      }
      throw error;
    }
    throw new RuntimeError(
      `convention "${convention}"'s ${rule} broke reading a ${call.method} call`,
      { kind: "internal", cause: error },
    );
  }
};

/**
 * `error` without its frames (a copy: its prototype, its own properties, `stack` `""`), anything
 * else as it is: cucumber's error as a cause, its frames cucumber's and the builder's (the place is
 * the call's, the error's own frames).
 */
const withoutFrames = (error: unknown) => {
  if (!(error instanceof Error)) {
    return error;
  }
  const { stack, ...descriptors } = Object.getOwnPropertyDescriptors(error);
  return Object.create(Object.getPrototypeOf(error) as object | null, {
    ...descriptors,
    stack: { value: "", configurable: true, writable: true },
  }) as Error;
};

/**
 * The error for a definition cucumber refuses (`call`'s): its sentence (a parameter type by its
 * name, whatever method defined it, else the method), cucumber's error its cause (its whole
 * message: an expression's quotes it, its pointer under it), without its frames.
 */
export const definitionError = (call: CallPlace, cause: unknown) =>
  errorAt(
    call,
    `${call.defines ?? call.method} can't be defined`,
    withoutFrames(cause),
  );

/**
 * Anything else thrown at a call (the user's definition function wrapper's, as it wraps the call's
 * code) gets the call's frames, as node mode has it: a V8 stack's first line, its own `Error`,
 * replaced by the error's (a Firefox or Safari one has none: `withHeader`). The runtime's own
 * errors say where themselves.
 */
export const placeAt = ({ stack }: CallPlace, error: unknown) => {
  if (
    !(error instanceof RuntimeError) &&
    error instanceof Error &&
    error.stack &&
    stack
  ) {
    error.stack = withHeader(stack, `${error.name}: ${error.message}`);
  }
};
