// A run's failures as a Vitest host throws them. Vitest's runner gives a test's error to
// `processError`, which builds the diff from its `expected` and `actual`, makes them text, and
// returns its `serializeValue` copy, changing the error it's given. So the host throws its own
// copies, made first: Vitest changes those, the user's errors never touched. Each copy:
// - the copy: `copyOf` (`../../utils/errorTree.ts`): an assertion's
//   `expected` and `actual` the originals (Vitest's diff the one it would make), one with its diff
//   (Storybook's instrumented `expect` made it) without them; its AggregateErrors told by the
//   originals (one with its own `toJSON` is copied from what that returns: not spread);
// - a scenario step's error: its step's line as the first frame of its copy's stack (`./stacks.ts`);
// - a user's AggregateError, at any depth (a member's, a cause's), spread as Vitest's runner
//   spreads a test's own one level (`docs/content/developers/vitest/errors.mdx`): its copy
//   without `errors` (Vitest would dump them, and lose its message: `docs/content/developers/issues.mdx`
//   28), its message its own (none: its fallback, `[code]`, else its count), its cause the list of its members' headers (a cause
//   without frames, its name their count: Vitest and a browser's console print it `Caused by: 2 errors:`; a
//   reporter that shows no cause, Vitest's JSON and TAP, has no list; a member that isn't an error as
//   Vitest's `inspect` writes it), its own cause after the list; then each member's copy as a
//   failure of its own, depth first; a cause that's one stays the cause, its members after its
//   error. A copy seen before isn't spread again (`serializeValue` keeps a cycle as a cycle);
// - a cycle (an error that's its own ancestor, through `cause` or `errors`): cut, the repeated
//   error its header and `[Circular]` as text (Vitest recurses into a cyclic cause until a
//   `RangeError`, `docs/content/developers/issues.mdx` 22; it prints a cause that's text as
//   `Caused by: <text>`).
// Several in one AggregateError, which Vitest spreads into its members. Anywhere.
import {
  copyOf,
  errorCount,
  fallbackMessageOf,
  headerOf,
  isError,
  valueText,
} from "../../utils/errorTree.ts";
import { type StepFrame, withFrames } from "./stacks.ts";

/** A run's failure: what was thrown, and the frame of the step it's at (none for a hook's). */
export interface Failure {
  value: unknown;
  frame?: StepFrame;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * `copy` with `frame` as its stack's first frame (a copy whose stack is text, not a place's parsed
 * frames, `stacks`, which Vitest reads instead; once per copy).
 */
const withFrame = (
  copy: unknown,
  frame: StepFrame | undefined,
  framed: WeakSet<object>,
) => {
  if (
    frame &&
    isObject(copy) &&
    !framed.has(copy) &&
    typeof copy.stack === "string" &&
    !("stacks" in copy)
  ) {
    framed.add(copy);
    copy.stack = withFrames(copy.stack, [frame]);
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
    return valueText(member);
  }
  const header = headerOf(member, aggregates.has(member));
  return path.includes(member) ? `${header} [Circular]` : header;
};

/**
 * AggregateError copy `copy` made printable (`path`: its ancestors and itself): its message its
 * fallback if empty; its members' list its cause (named by their count: `Caused by: 2 errors:`; no
 * stack, no frames), its own cause the list's; its `errors` taken off.
 * Gives its members.
 */
const listedAggregate = (
  copy: Record<string, unknown>,
  path: readonly object[],
  aggregates: WeakSet<object>,
): unknown[] => {
  const members = copy.errors as unknown[];
  const fallback = fallbackMessageOf(copy, true);
  if (fallback !== undefined) {
    copy.message = fallback;
  }
  if (members.length > 0) {
    const list: Record<string, unknown> = {
      name: errorCount(members.length),
      message: members
        .map((member) => `\n  ${listed(member, path, aggregates)}`)
        .join(""),
      stack: "",
    };
    if ("cause" in copy) {
      list.cause = copy.cause;
    }
    copy.cause = list;
  }
  Reflect.deleteProperty(copy, "errors");
  return members;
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
  const { copy, aggregates } = copyOf(value);
  return spread(copy, [], new WeakSet(), aggregates).map((each) =>
    withFrame(each, frame, framed),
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
