// A run's failures as a Vitest host throws them. Vitest's runner gives a test's error to
// `processError`, which builds the diff from its `expected` and `actual`, makes them text, and
// returns its `serializeValue` copy, changing the error it's given. So the host throws its own
// copies, made first: Vitest changes those, the user's errors never touched. Each copy:
// - an assertion's `expected` and `actual`: the originals, back on each error's copy (the error and
//   its causes), each original walked next to its copy (an error with its own `toJSON`, chai's
//   AssertionError, is copied from what it returns: no map finds its copy), so Vitest's diff is the
//   one it would make (serialized, a `Set` or a `Map` would diff as `{}`);
// - a scenario step's error: its step's line as the first frame of its copy's stack (`./stacks.ts`);
// - a user's AggregateError: its copy without `errors` (never an AggregateError: a plain copy), then
//   its members' copies, one level, each with the step's line too (Vitest spreads an AggregateError
//   and drops it; a nested one stays as Vitest prints it).
// Several in one AggregateError, which Vitest spreads into its members. Anywhere.
import { serializeValue } from "@vitest/utils/serialize";
import { isAggregate, isError } from "./errorKinds.ts";
import { type StepFrame, withStepFrame } from "./stacks.ts";

/** A run's failure: what was thrown, and the frame of the step it's at (none for a hook's). */
export interface Failure {
  value: unknown;
  frame?: StepFrame;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * Puts each original error's `expected` and `actual` on its copy: `error`, its causes and an
 * AggregateError's errors, each walked next to its copy (`visited`: the copies done; one that isn't
 * an object, e.g. a cycle cut as `[Circular]` or what a `toJSON` returned, ends the walk there).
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
  for (const key of ["expected", "actual"]) {
    if (key in error) {
      copy[key] = Reflect.get(error, key);
    }
  }
  restoreDiffValues(Reflect.get(error, "cause"), copy.cause, visited);
  if (isAggregate(error) && Array.isArray(copy.errors)) {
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
 * `failure`'s copies as Vitest serializes them, the diff's originals back, its step's frame first:
 * one, or a user's AggregateError's head and members (`framed`: the copies already framed).
 */
const serializedErrors = (
  { value, frame }: Failure,
  framed: WeakSet<object>,
): unknown[] => {
  const copy = serializeValue(value);
  restoreDiffValues(value, copy, new WeakSet());
  if (isAggregate(value) && isObject(copy)) {
    const members: unknown[] = Array.isArray(copy.errors) ? copy.errors : [];
    delete copy.errors;
    return [copy, ...members].map((each) => withFrame(each, frame, framed));
  }
  return [withFrame(copy, frame, framed)];
};

/** What a Vitest host throws for `failures`: one copy as it is, several in one AggregateError. */
export const thrownFor = (failures: readonly Failure[], what: string) => {
  const framed = new WeakSet<object>();
  const errors = failures.flatMap((failure) =>
    serializedErrors(failure, framed),
  );
  return errors.length === 1
    ? errors[0]
    : new AggregateError(errors, `${what}: ${String(errors.length)} errors`);
};
