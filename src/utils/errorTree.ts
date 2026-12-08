// An error and what hangs off it, as the plugin prints them (`notes/rewrite.md`, "Printing errors:
// the shape"), as much of it as can be Vitest's own printing: Vitest's printer prints an error with
// its cause chain (its `Caused by:` blocks), and the plugin adds what Vitest has no form for, an
// AggregateError's members. The chain is cut at each AggregateError that has members: Vitest prints
// the chain down to it, then its members follow under a `Caused by:` line (Vitest's own heading of
// a cause without a name, as the Vitest hosts list them: `../worker/errors/serializedErrors.ts`),
// each printed the same way two spaces deeper, then the rest of the chain, its cause first
// (`Caused by: ` and what Vitest prints for it, as Vitest writes a cause). So the members sit right
// under their AggregateError, before its cause: a heading belongs to the nearest error above it at
// its indent.
// The tree is printed from one copy of the error (`copyOf`, which a Vitest host's failures are made
// from too: `serializeValue`'s, plain objects, every property their own, a cycle kept as a cycle,
// as Vitest's printer gets a worker's errors; an assertion's values the originals; its
// AggregateErrors told by the originals, a copy having no class left), each error given to the
// printer as a shallow copy of its own, so the user's error is never touched. A value that isn't an
// error is text as Vitest's `inspect` writes it (a string as it is), as the runtime writes a thrown
// one.
// What Vitest can't print is prepared on the copy it's given: a cycle (an error that's its own
// ancestor) cut as its header and `[Circular]` (Vitest recurses into a cyclic cause until a
// `RangeError`), an AggregateError's `errors` left out (Vitest dumps them as a `Serialized Error`),
// an AggregateError without a message given its code in brackets (`[ECONNREFUSED]`, as Node shows
// it), else its count (Vitest dumps an error without a message; any other such error is given as it
// is, the user's call). Anywhere.
import { inspect } from "@vitest/utils/display";
import { serializeValue } from "@vitest/utils/serialize";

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

/**
 * An error and its cause chain as text (Vitest's printer): its code frame only if `codeFrame` (the
 * error a text starts with; never a member's or a cut chain's rest, as Vitest never gives a cause
 * one).
 */
export type ChainPrinter = (
  error: object,
  options: { codeFrame: boolean },
) => Promise<string>;

/** `text`'s first line. */
export const firstLineOf = (text: string) => text.split("\n", 1)[0] ?? "";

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

/** Whether `error` has its diff already (made in Storybook's page, or by its instrumenter). */
export const hasDiff = (error: object) =>
  "diff" in error && typeof error.diff === "string";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** An error's copy (`copyOf`), and its AggregateErrors' copies. */
export interface ErrorCopy {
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
 * `showDiff`, which Vitest would diff again.
 */
export const copyOf = (value: unknown): ErrorCopy => {
  const copy: unknown = serializeValue(value);
  const aggregates = new WeakSet<object>();
  const visited = new WeakSet<object>();
  const walk = (error: unknown, each: unknown): void => {
    if (!isError(error) || !isRecord(each) || visited.has(each)) {
      return;
    }
    visited.add(each);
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
  const count = Array.isArray(errors) ? errors.length : 0;
  return count === 1 ? "1 error" : `${String(count)} errors`;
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

/** What a tree is printed with: Vitest's printer, and the copy's AggregateErrors (`copyOf`). */
interface Printing {
  print: ChainPrinter;
  aggregates: WeakSet<object>;
}

/**
 * Copied error `error` as the printer is given it: a shallow copy without `cause` and `errors`, an
 * AggregateError without a message given its fallback.
 */
const alone = (
  error: object,
  { aggregates }: Printing,
): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...error };
  delete copy.cause;
  delete copy.errors;
  const fallback = fallbackMessageOf(error, aggregates.has(error));
  if (fallback !== undefined) {
    copy.message = fallback;
  }
  return copy;
};

/** A value that isn't an error as text: a string as it is, else as Vitest's `inspect` writes it. */
export const valueText = (value: unknown): string =>
  typeof value === "string" ? value : inspect(value);

/** Whether copy `error` is an AggregateError's with members: where a chain is cut. */
const hasMembers = (
  error: object,
  { aggregates }: Printing,
): error is { errors: unknown[] } =>
  aggregates.has(error) &&
  "errors" in error &&
  Array.isArray(error.errors) &&
  error.errors.length > 0;

/** `text`'s lines indented one level (two spaces), empty ones left empty. */
const indented = (text: string) =>
  text
    .split("\n")
    .map((line) => (line === "" ? line : `  ${line}`))
    .join("\n");

/** A member, a cause: its text, or its header and `[Circular]` if it's one of `path`. */
const partText = async (
  value: unknown,
  path: readonly object[],
  printing: Printing,
): Promise<string> => {
  if (!isError(value)) {
    return valueText(value);
  }
  if (path.includes(value)) {
    return `${headerOf(value, printing.aggregates.has(value))} [Circular]`;
  }
  return chainText(value, path, false, printing);
};

/**
 * What follows AggregateError `error` (its chain cut there; `path` its ancestors and itself): its
 * members under `Caused by:`, each a level deeper, then the rest of its chain.
 */
const afterCut = async (
  error: { errors: unknown[] },
  path: readonly object[],
  printing: Printing,
): Promise<string[]> => {
  const texts = await Promise.all(
    error.errors.map((member) => partText(member, path, printing)),
  );
  const blocks = [`Caused by:\n${texts.map(indented).join("\n\n")}`];
  const cause = causeOf(error);
  if (cause !== undefined) {
    blocks.push(`Caused by: ${await partText(cause, path, printing)}`);
  }
  return blocks;
};

/**
 * `error` and its chain as text (`path`: its ancestors): Vitest prints the chain down to the first
 * AggregateError with members (its copy: each error alone, linked by `cause`, a cycle or a value
 * that isn't an error its last cause, as text or as it is), then that AggregateError's members and
 * the rest follow (`afterCut`).
 */
const chainText = async (
  error: object,
  path: readonly object[],
  codeFrame: boolean,
  printing: Printing,
): Promise<string> => {
  const chain: object[] = [];
  const head = alone(error, printing);
  let copy = head;
  let current = error;
  for (;;) {
    chain.push(current);
    if (hasMembers(current, printing)) {
      break;
    }
    const cause = causeOf(current);
    if (cause === undefined) {
      break;
    }
    if (!isError(cause) || [...path, ...chain].includes(cause)) {
      copy.cause = isError(cause)
        ? `${headerOf(cause, printing.aggregates.has(cause))} [Circular]`
        : cause;
      break;
    }
    const next = alone(cause, printing);
    copy.cause = next;
    copy = next;
    current = cause;
  }
  const own = (await printing.print(head, { codeFrame })).replace(/\s+$/, "");
  return hasMembers(current, printing)
    ? [own, ...(await afterCut(current, [...path, ...chain], printing))].join(
        "\n\n",
      )
    : own;
};

/** `error` as text: Vitest's printing of it and its chain, its members added. */
export const errorText = async (error: unknown, print: ChainPrinter) => {
  if (!isError(error)) {
    return valueText(error);
  }
  const { copy, aggregates } = copyOf(error);
  return isError(copy)
    ? chainText(copy, [], true, { print, aggregates })
    : valueText(copy);
};

/**
 * What follows `error`'s own text (its header and frames): its members and its cause, as
 * `errorText` writes them; `""` if it has neither (the preview appends it to the error's message).
 */
export const detailsText = async (value: unknown, print: ChainPrinter) => {
  if (!isError(value)) {
    return "";
  }
  const { copy: error, aggregates } = copyOf(value);
  if (!isError(error)) {
    return "";
  }
  const printing = { print, aggregates };
  if (hasMembers(error, printing)) {
    return (await afterCut(error, [error], printing)).join("\n\n");
  }
  const cause = causeOf(error);
  return cause === undefined
    ? ""
    : `Caused by: ${await partText(cause, [error], printing)}`;
};
