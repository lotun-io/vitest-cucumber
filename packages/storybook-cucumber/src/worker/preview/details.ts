// What the preview shows of an error it throws, its members and causes too: Storybook keeps an
// error's `name`, `message` and `stack` alone (the play's error section prints `stack`, else `name:
// message`; Chrome's console prints `stack`), so they go into its message. The error's details,
// as the plugin prints them (`detailsText`: an AggregateError's members under `Caused by errors:`,
// then its cause chain, each as Vitest prints an error, diffs included), after its message and a
// blank line, a blank line after them (a stack's frames follow its message). An AggregateError
// without a message gets its fallback first (`[code]`, else its count). A V8 stack's header made
// `Name: message` again (`stackWithHeader`); a Firefox or Safari stack has none. Once per error (a
// BeforeAll failure is thrown again for each story that plays). A print that fails (no answer
// from the dev server) leaves the error as it is. The preview only.
import {
  type ChainPrinter,
  detailsText,
  fallbackMessageOf,
  stackWithHeader,
} from "@lotun/vitest-cucumber/internal/platform";

/** The errors given their details already. */
const detailed = new WeakSet<Error>();

/** Error `value`'s details (its members and causes) added to its message, printed by `print`. */
export const withDetails = async (value: unknown, print: ChainPrinter) => {
  if (!(value instanceof Error) || detailed.has(value)) {
    return;
  }
  detailed.add(value);
  const details = await detailsText(value, print).catch(() => "");
  if (details === "") {
    return;
  }
  const message = `${fallbackMessageOf(value) ?? value.message}\n\n${details}\n`;
  value.message = message;
  if (typeof value.stack === "string" && value.stack !== "") {
    value.stack = stackWithHeader(value.stack, `${value.name}: ${message}`);
  }
};
