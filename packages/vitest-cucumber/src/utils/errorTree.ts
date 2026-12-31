// An error and what hangs off it, as the plugin reads them (why errors have the shape they have:
// `docs/content/developers/vitest/errors.mdx`): whether a value is an error Vitest can print (another realm's, a serialized copy),
// whether it's an AggregateError, its name, message and header (`Name: <first line>`), the message
// an AggregateError without one is given (its code in brackets, `[ECONNREFUSED]`, as Node shows it,
// else its count: Vitest dumps an error without a message; any other such error is as it is, the
// user's call), a value that isn't an error as text (Vitest's `inspect`, a string as it is), and one
// copy of an error tree (`copyOf`, which a Vitest host's failures are made from:
// `serializeValue`'s, plain objects, every property their own, a cycle kept as a cycle, as Vitest's
// printer gets a worker's errors; an assertion's values the originals; its AggregateErrors told by
// the originals, a copy having no class left), so the user's error is never touched. Anywhere.
import { inspect } from "@vitest/utils/display";
import { serializeValue } from "@vitest/utils/serialize";
import { pluginError } from "./errors.ts";

/**
 * Whether Vitest can print `value` as an error: an `Error`, or else an object with a string `stack`
 * (an error from another realm, or a copy of one: a page's, `serializeValue`'s).
 */
export const isError = (value: unknown): value is object =>
  value instanceof Error ||
  (typeof value === "object" &&
    value !== null &&
    "stack" in value &&
    typeof value.stack === "string");

/**
 * Whether original `error` is an AggregateError (a subclass too; from another realm: its name and
 * its errors). A copy has no class left: its AggregateErrors are `copyOf`'s.
 */
export const isAggregateError = (error: unknown): error is AggregateError =>
  error instanceof AggregateError ||
  (typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AggregateError" &&
    "errors" in error &&
    Array.isArray(error.errors));

/** `text`'s first line. */
const firstLineOf = (text: string) => text.split("\n", 1)[0] ?? "";

/** `error`'s message, `""` if it has none. */
export const messageOf = (error: object) =>
  "message" in error && typeof error.message === "string" ? error.message : "";

/** `error`'s name, `Error` if it has none. */
export const nameOf = (error: object) =>
  "name" in error && typeof error.name === "string" && error.name !== ""
    ? error.name
    : "Error";

/** `error`'s cause, `undefined` if it has none. */
const causeOf = (error: object): unknown =>
  "cause" in error ? error.cause : undefined;

/** Whether `error` has its diff already (Storybook's instrumented `expect` made it). */
const hasDiff = (error: object) =>
  "diff" in error && typeof error.diff === "string";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** An error's copy (`copyOf`), and its AggregateErrors' copies. */
interface ErrorCopy {
  copy: unknown;
  aggregates: WeakSet<object>;
}

/**
 * `value`'s copy as Vitest's runner makes a test's error (`serializeValue`), and the copies of its
 * AggregateErrors (itself, its causes, its AggregateErrors' members, at every depth), told by the
 * originals: a copy has no class left (a subclass's keeps its own name). Each original walked next
 * to its copy, each copy once (an error with its own `toJSON`, chai's AssertionError, is copied from
 * what it returns: no map of originals finds its copy; one that isn't an object, e.g. what a
 * `toJSON` returned, ends the walk there). An assertion's `expected` and `actual` the originals on
 * its copy, so Vitest's diff is the one it would make (serialized, a `Set` or a `Map` would diff as
 * `{}`); one that has its diff already keeps it, its copy without `expected`, `actual` and
 * `showDiff`, which Vitest would diff again. A copy without a stack (its error's deleted, or not
 * text) has its error's header as one, for its step's frame.
 */
const copied = (value: unknown): ErrorCopy => {
  const copy: unknown = serializeValue(value);
  const aggregates = new WeakSet<object>();
  const visited = new WeakSet<object>();
  const walk = (error: unknown, each: unknown): void => {
    if (!isError(error) || !isRecord(each) || visited.has(each)) {
      return;
    }
    visited.add(each);
    if (typeof each.stack !== "string") {
      each.stack = headerOf(error);
    }
    if (hasDiff(error)) {
      for (const key of ["expected", "actual", "showDiff"]) {
        Reflect.deleteProperty(each, key);
      }
    } else {
      for (const key of ["expected", "actual"]) {
        if (key in error) {
          each[key] = Reflect.get(error, key);
        }
      }
    }
    walk(causeOf(error), each.cause);
    if (isAggregateError(error) && Array.isArray(each.errors)) {
      aggregates.add(each);
      const members: unknown[] = each.errors;
      const originals: unknown[] = error.errors;
      originals.forEach((member, index) => {
        walk(member, members[index]);
      });
    }
  };
  walk(value, copy);
  return { copy, aggregates };
};

/**
 * `value`'s copy (`copied`). One that can't be copied (its own `toJSON` throws, which the copy is made
 * from): the plugin's error at its frames, its cause what that threw, as the runtime's for one whose
 * message throws, so the run's other failures are still shown.
 */
export const copyOf = (value: unknown): ErrorCopy => {
  try {
    return copied(value);
  } catch (cause) {
    const stack = isError(value) ? (value as Error).stack : "";
    return copied(pluginError("thrown value can't be shown", { cause, stack }));
  }
};

/** `count` errors, as text: `1 error`, `2 errors`. */
export const errorCount = (count: number) =>
  count === 1 ? "1 error" : `${String(count)} errors`;

/**
 * The message an AggregateError without one is shown with: its `code` in brackets
 * (`[ECONNREFUSED]`), else its count (`2 errors`); none for any other error, or one with a message.
 * `aggregate`: whether it's one (a copy's caller may know better than its name: a subclass's).
 */
export const fallbackMessageOf = (
  error: object,
  aggregate: boolean = isAggregateError(error),
): string | undefined => {
  if (!aggregate || messageOf(error) !== "") {
    return undefined;
  }
  const code: unknown = Reflect.get(error, "code");
  if (typeof code === "string" || typeof code === "number") {
    return `[${String(code)}]`;
  }
  const errors: unknown = Reflect.get(error, "errors");
  return errorCount(Array.isArray(errors) ? errors.length : 0);
};

/**
 * `error`'s first line as Vitest's header writes it: `Name: <first line>`, or its name alone
 * (`aggregate`: whether it's an AggregateError, for its fallback message).
 */
export const headerOf = (
  error: object,
  aggregate: boolean = isAggregateError(error),
) => {
  const message = fallbackMessageOf(error, aggregate) ?? messageOf(error);
  return message === ""
    ? nameOf(error)
    : `${nameOf(error)}: ${firstLineOf(message)}`;
};

/** A value that isn't an error as text: a string as it is, else as Vitest's `inspect` writes it. */
export const valueText = (value: unknown): string =>
  typeof value === "string" ? value : inspect(value);
