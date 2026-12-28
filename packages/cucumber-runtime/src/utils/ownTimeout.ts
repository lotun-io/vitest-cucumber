// A call's own `timeout` option read (a hook's, a maker's, a parameter type's: the runtime's makers
// and the `"@lotun/vitest-cucumber"` preset's), and a maker's `(make)` or `({ timeout }, make)`. The
// value kept as written, a number or a name: its convention makes a limit of it as a run needs it
// (`ConventionRules["timeoutOf"]`). A wrong one is the user's error. The plugin reads its builders'
// timeouts with `readTimeout` too. Anywhere.
import type { WrittenTimeout } from "../types/convention.ts";
import { RuntimeError } from "./errors.ts";

/**
 * A `timeout` as written: none for `null` too; what's no number or name, refused by an error of
 * `refuse`'s, told what it should be.
 */
export const readTimeout = (
  timeout: unknown,
  refuse: (expected: string) => Error,
): WrittenTimeout => {
  if (timeout === undefined || timeout === null) {
    return undefined;
  }
  if (
    typeof timeout === "string" ||
    (typeof timeout === "number" && !Number.isNaN(timeout))
  ) {
    return timeout;
  }
  throw refuse("should be a number of milliseconds or a tag's name (a string)");
};

/** `options`' `timeout` as written (`readTimeout`), a wrong one `method`'s user's error. */
export const ownTimeout = (method: string, options: { timeout?: unknown }) =>
  readTimeout(
    options.timeout,
    (expected) =>
      new RuntimeError(`${method}'s timeout option ${expected}`, {
        kind: "user",
      }),
  );

/** A maker's call: `(make)` or `({ timeout }, make)`. */
export const makerArguments = (
  method: string,
  [first, second]: unknown[],
): { make: (...args: never[]) => unknown; timeout: WrittenTimeout } => {
  if (typeof first === "function") {
    return { make: first as () => unknown, timeout: undefined };
  }
  if (typeof first !== "object" || first === null) {
    throw new RuntimeError(
      `${method}'s first argument should be its options (an object) or its maker (a function)`,
      { kind: "user" },
    );
  }
  if (typeof second !== "function") {
    throw new RuntimeError(
      `${method}'s second argument should be its maker (a function)`,
      { kind: "user" },
    );
  }
  return { make: second as () => unknown, timeout: ownTimeout(method, first) };
};
