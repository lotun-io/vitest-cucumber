// An assertion's diff, made where its values are: in Storybook's page, a failure's values can't
// cross to the printer (a `Set`, a DOM node, a function), so its diff is made before it leaves, as
// Vitest's runner makes it in a worker (`@vitest/utils/error`'s `processError`: `diff`, its
// `expected` and `actual` made text). Each error of a failure's tree: the error, its causes, an
// AggregateError's members at every depth, each once (a cycle walked once). One that has a `diff`
// is left as it is (Storybook's instrumented `expect` made it, from the real values; a second
// pass would diff the text it left, `Expected: "3"`). `processError` is given each error alone (in
// its `seen`: it recurses into no cause, nor replaces one by its copy), so the tree keeps its
// shape. The default diff options (a page has no project's `test.diff`). Anywhere a page runs.
import { processError } from "@vitest/utils/error";
import { isAggregateError, isError } from "../../utils/errorTree.ts";

/** Whether `error` has its diff already. */
export const hasDiff = (error: object) =>
  "diff" in error && typeof error.diff === "string";

/** Makes the diff of each assertion error in `value`'s tree that has none (`seen`: those done). */
export const withDiffs = (
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
) => {
  if (!isError(value) || seen.has(value)) {
    return;
  }
  seen.add(value);
  if (!hasDiff(value)) {
    processError(value, undefined, new WeakSet([value]));
  }
  withDiffs(Reflect.get(value, "cause"), seen);
  if (isAggregateError(value)) {
    for (const member of value.errors as unknown[]) {
      withDiffs(member, seen);
    }
  }
};
