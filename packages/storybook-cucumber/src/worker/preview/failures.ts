// A run's failures in the browser's console, where Storybook logs the error a story's play throws. No engine's
// console shows an AggregateError's members, and Chrome's never ends drawing a cyclic cause: the
// failures are the plugin's copies, as in Vitest (an AggregateError spread into its members, a cycle
// cut), made errors again for the console to draw. The preview only.
import {
  type Failure,
  headerOf,
  isError,
  messageOf,
  nameOf,
  thrownFor,
} from "@lotun/vitest-cucumber/internal/platform";

/** `copy` (plain data) as an error, its causes too; a cause that's text stays text. */
const asError = (copy: unknown): unknown => {
  if (!isError(copy)) {
    return copy;
  }
  const { cause, stack } = copy as { cause?: unknown; stack?: unknown };
  return Object.assign(
    new Error(
      messageOf(copy),
      cause === undefined ? undefined : { cause: asError(cause) },
    ),
    { name: nameOf(copy), stack: stack || headerOf(copy) },
  );
};

/**
 * What the preview throws for `failures` (`what` failed): one as it is, several in one error that counts
 * them. Logged first in a console group `label` (none: not logged), then its members (the failures, or
 * its AggregateErrors' own): Storybook logs it again as it's thrown, after the group.
 */
export const previewError = (
  failures: readonly Failure[],
  what: string,
  label?: string,
): unknown => {
  const thrown = thrownFor(failures, what);
  const errors: unknown[] =
    thrown instanceof AggregateError
      ? thrown.errors.map(asError)
      : [asError(thrown)];
  if (thrown instanceof AggregateError && failures.length > 1) {
    // No stack: its frames would be the addon's.
    errors.unshift(
      Object.assign(new Error(thrown.message), {
        stack: `Error: ${thrown.message}`,
      }),
    );
  }
  if (label !== undefined) {
    console.group(label);
    for (const error of errors) {
      console.error(error);
    }
    console.groupEnd();
  }
  return errors[0];
};
