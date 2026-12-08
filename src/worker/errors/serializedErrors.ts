// A run's failures as a Vitest host throws them. Vitest's runner gives a test's error to
// `processError`, which builds the diff from its `expected` and `actual`, makes them text, and
// returns its `serializeValue` copy, changing the error it's given. So the host throws its own
// copies, made first: Vitest changes those, the user's errors never touched. Each copy:
// - an assertion's `expected` and `actual`: the originals, back on each error's copy (the error and
//   its causes), each original walked next to its copy (an error with its own `toJSON`, chai's
//   AssertionError, is copied from what it returns: no map finds its copy), so Vitest's diff is the
//   one it would make (serialized, a `Set` or a `Map` would diff as `{}`). An original that has its
//   diff already (made in Storybook's page, `./diffs.ts`, its values left as text) keeps it: its
//   copy goes without `expected`, `actual` and `showDiff`, which Vitest would diff again;
// - a scenario step's error: its step's line as the first frame of its copy's stack (`./stacks.ts`);
// - a user's AggregateError, at any depth (a member's, a cause's): told by the original (an error
//   `instanceof AggregateError`, a subclass too, or named `AggregateError`, another realm's), its
//   copy found by `serializeValue`'s own map of originals to copies (a copy has no class left: a
//   subclass's keeps only its own name and constructor's); one with its own `toJSON` is copied
//   from what that returns, not found: not spread. Spread, as Vitest's runner
//   spreads a test's own one level (`notes/rewrite.md`, "Printing errors: the shape"): its copy
//   without `errors` (Vitest would dump them), its message its members' headers under `Caused by
//   errors:` (none, its fallback first: `[code]`, else its count), a V8 stack's header made
//   `Name: message` again (a reporter printing `stack`, Vitest's JSON, shows it), then each
//   member's copy as a failure of its own, depth first; a cause that's one stays the cause, its members after its
//   error. A copy seen before isn't spread again (`serializeValue` keeps a cycle as a cycle);
// - a cycle (an error that's its own ancestor, through `cause` or `errors`): cut, the repeated
//   error its header and `[Circular]` as text (Vitest recurses into a cyclic cause until a
//   `RangeError`; it prints a cause that's text as `Caused by: <text>`).
// Several in one AggregateError, which Vitest spreads into its members. Anywhere.
import { serializeValue } from "@vitest/utils/serialize";
import {
  fallbackMessageOf,
  headerOf,
  isAggregateError,
  isError,
} from "../../utils/errorTree.ts";
import { stackWithHeader } from "../../utils/stackFrames.ts";
import { hasDiff } from "./diffs.ts";
import { type StepFrame, withStepFrame } from "./stacks.ts";

/** A run's failure: what was thrown, and the frame of the step it's at (none for a hook's). */
export interface Failure {
  value: unknown;
  frame?: StepFrame;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Puts each original error's `expected` and `actual` on its copy (one with its diff: its copy
 * without them and `showDiff`): `error`, its causes and an AggregateError's errors, each walked
 * next to its copy (`visited`: the copies done; one that isn't an object, e.g. a cycle cut as
 * `[Circular]` or what a `toJSON` returned, ends the walk there).
 */
const restoreDiffValues = (
  error: unknown,
  copy: unknown,
  visited: WeakSet<object>,
) => {
  if (!isError(error) || !isObject(copy) || visited.has(copy)) {
    return;
  }
  visited.add(copy);
  if (hasDiff(error)) {
    for (const key of ["expected", "actual", "showDiff"]) {
      Reflect.deleteProperty(copy, key);
    }
  } else {
    for (const key of ["expected", "actual"]) {
      if (key in error) {
        copy[key] = Reflect.get(error, key);
      }
    }
  }
  restoreDiffValues(Reflect.get(error, "cause"), copy.cause, visited);
  if (isAggregateError(error) && Array.isArray(copy.errors)) {
    const members: unknown[] = copy.errors;
    const originals: unknown[] = error.errors;
    originals.forEach((member, index) => {
      restoreDiffValues(member, members[index], visited);
    });
  }
};

/** `copy` with `frame` as its stack's first frame (a copy whose stack is text; once per copy). */
const withFrame = (
  copy: unknown,
  frame: StepFrame | undefined,
  framed: WeakSet<object>,
) => {
  if (
    frame &&
    isObject(copy) &&
    !framed.has(copy) &&
    typeof copy.stack === "string"
  ) {
    framed.add(copy);
    copy.stack = withStepFrame(copy.stack, frame);
  }
  return copy;
};

/**
 * A member as its AggregateError's list names it: its header, `[Circular]` if it's an ancestor
 * (`aggregates`: the AggregateErrors' copies).
 */
const listed = (
  member: unknown,
  path: readonly object[],
  aggregates: WeakSet<object>,
) => {
  if (!isError(member)) {
    return typeof member === "object" && member !== null
      ? ((JSON.stringify(member) as string | undefined) ?? "{}")
      : String(member as string);
  }
  const header = headerOf(member, aggregates.has(member));
  return path.includes(member) ? `${header} [Circular]` : header;
};

/**
 * AggregateError copy `copy` made printable (`path`: its ancestors and itself): its message its
 * fallback if empty, then its members' list; its `errors` taken off. Gives its members.
 */
const listedAggregate = (
  copy: Record<string, unknown>,
  path: readonly object[],
  aggregates: WeakSet<object>,
): unknown[] => {
  const members = copy.errors as unknown[];
  const message =
    fallbackMessageOf(copy, true) ??
    (typeof copy.message === "string" ? copy.message : "");
  const list = members.map((member) => `  ${listed(member, path, aggregates)}`);
  copy.message =
    list.length > 0
      ? `${message}\n\nCaused by errors:\n${list.join("\n")}`
      : message;
  if (typeof copy.stack === "string") {
    copy.stack = stackWithHeader(
      copy.stack,
      `${String(copy.name)}: ${copy.message}`,
    );
  }
  Reflect.deleteProperty(copy, "errors");
  return members;
};

/** `object[key]`, `undefined` if reading it throws (a getter). */
const read = (object: object, key: string): unknown => {
  try {
    return Reflect.get(object, key);
  } catch {
    return undefined;
  }
};

/** Whether original `error` is an AggregateError: a subclass too, or another realm's by its name. */
const isAggregateOriginal = (error: object) =>
  error instanceof AggregateError || read(error, "name") === "AggregateError";

/**
 * The copies of original `value`'s AggregateErrors (itself, its causes, its AggregateErrors'
 * members, at every depth, each once), by `copies`, `serializeValue`'s map of originals to copies.
 */
const aggregateCopies = (
  value: unknown,
  copies: WeakMap<object, unknown>,
): WeakSet<object> => {
  const aggregates = new WeakSet<object>();
  const visited = new WeakSet<object>();
  const walk = (each: unknown): void => {
    if (!isError(each) || visited.has(each)) {
      return;
    }
    visited.add(each);
    if (isAggregateOriginal(each)) {
      const copy = copies.get(each);
      if (isObject(copy) && Array.isArray(copy.errors)) {
        aggregates.add(copy);
      }
      const members = read(each, "errors");
      if (Array.isArray(members)) {
        members.forEach(walk);
      }
    }
    walk(read(each, "cause"));
  };
  walk(value);
  return aggregates;
};

/**
 * Copy `copy` and what hangs off it as failures (`path`: its ancestors; `seen`: the copies spread;
 * `aggregates`: the AggregateErrors' copies): itself, an AggregateError's members, depth first, then
 * its cause chain's AggregateErrors' members (each after its error), the chain cut where it repeats.
 */
const spread = (
  copy: unknown,
  path: readonly object[],
  seen: WeakSet<object>,
  aggregates: WeakSet<object>,
): unknown[] => {
  if (!isObject(copy)) {
    return [copy];
  }
  if (seen.has(copy)) {
    return [];
  }
  seen.add(copy);
  const failures: unknown[] = [copy];
  const own = [...path, copy];
  if (aggregates.has(copy)) {
    for (const member of listedAggregate(copy, own, aggregates)) {
      if (!(isObject(member) && own.includes(member))) {
        failures.push(...spread(member, own, seen, aggregates));
      }
    }
  }
  let error: Record<string, unknown> = copy;
  const chain = [...own];
  while (isObject(error.cause)) {
    const cause = error.cause;
    if (chain.includes(cause)) {
      error.cause = `${headerOf(cause, aggregates.has(cause))} [Circular]`;
      break;
    }
    chain.push(cause);
    if (aggregates.has(cause) && !seen.has(cause)) {
      seen.add(cause);
      for (const member of listedAggregate(cause, chain, aggregates)) {
        if (!(isObject(member) && chain.includes(member))) {
          failures.push(...spread(member, chain, seen, aggregates));
        }
      }
    }
    error = cause;
  }
  return failures;
};

/**
 * `failure`'s copies as Vitest serializes them, the diff's originals back, its step's frame first:
 * one, or with its AggregateErrors spread (`framed`: the copies already framed).
 */
const serializedErrors = (
  { value, frame }: Failure,
  framed: WeakSet<object>,
): unknown[] => {
  const copies = new WeakMap<object, unknown>();
  const copy = serializeValue(value, copies);
  restoreDiffValues(value, copy, new WeakSet());
  return spread(copy, [], new WeakSet(), aggregateCopies(value, copies)).map(
    (each) => withFrame(each, frame, framed),
  );
};

/** What a Vitest host throws for `failures`: one copy as it is, several in one AggregateError. */
export const thrownFor = (failures: readonly Failure[], what: string) => {
  const framed = new WeakSet<object>();
  const errors = failures.flatMap((failure) =>
    serializedErrors(failure, framed),
  );
  return errors.length === 1
    ? errors[0]
    : new AggregateError(
        errors,
        `${what} with ${String(errors.length)} errors`,
      );
};
