// What the preview shows of an error it throws, its members and causes too: Storybook keeps an
// error's `name`, `message` and `stack` alone (the play's error section prints `stack`, else `name:
// message`; Chrome's console prints `stack`), so they go into its message. The error's details,
// as the plugin prints them (`detailsText`: an AggregateError's members under `Caused by:`,
// then its cause chain, each as Vitest prints an error, diffs included), after its message and a
// blank line, a blank line after them (a stack's frames follow its message). An AggregateError
// without a message gets its fallback first (`[code]`, else its count). A V8 stack's header made
// `Name: message` again (`stackWithHeader`); a Firefox or Safari stack has none. Written on a copy
// (`copyOf`'s, an `Error`: Storybook handles an `Error` only), never the user's error, which
// stays as it was thrown; an error without details, or a print that fails (no answer from the dev
// server), thrown as it is. The preview only.
import {
  type ChainPrinter,
  copyOf,
  detailsText,
  fallbackMessageOf,
  stackWithHeader,
} from "@lotun/vitest-cucumber/internal/platform";

/**
 * What the preview throws for `value`: a copy of the error, its details (its members and causes,
 * printed by `print`) added to its message; `value` itself if it isn't an error or has none.
 */
export const withDetails = async (
  value: unknown,
  print: ChainPrinter,
): Promise<unknown> => {
  if (!(value instanceof Error)) {
    return value;
  }
  const details = await detailsText(value, print).catch(() => "");
  if (details === "") {
    return value;
  }
  const thrown: Error = Object.assign(new Error(), copyOf(value).copy);
  thrown.message = `${fallbackMessageOf(value) ?? value.message}\n\n${details}\n`;
  if (typeof thrown.stack === "string" && thrown.stack !== "") {
    thrown.stack = stackWithHeader(
      thrown.stack,
      `${thrown.name}: ${thrown.message}`,
    );
  }
  return thrown;
};
