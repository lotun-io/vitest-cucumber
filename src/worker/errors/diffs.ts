// An assertion's diff where Vitest's runner doesn't make it (the user's call 2026-12-08: no original
// diffed, in any host): in Storybook's page, made where its values are (they can't cross to the
// printer: a `Set`, a DOM node, a function), for the preview's printing of the plugin's copies
// (`diffedPrinter`). A Vitest host's copy carries the original values instead (`copyOf`), which
// Vitest's runner diffs with the project's `test.diff`; the copy Storybook's `step` gets too, which
// Storybook diffs. One that has a `diff` keeps it (Storybook's instrumented `expect` made it, from
// the real values; a second pass would diff the text it left, `Expected: "3"`). The default diff
// options (a page has no project's `test.diff`). Anywhere a page runs.
import { processError } from "@vitest/utils/error";
import { hasDiff } from "../../utils/errorTree.ts";

/**
 * `error`'s diff: its own if it has one, else the one Vitest's `processError` makes of its values,
 * given them alone (a stand-in with its `actual`, `expected`, `showDiff` and `diffOptions`: the
 * error itself untouched, `processError` writing its diff and its values' text on what it's
 * given); none if it asks for none (its rule: `showDiff`, or both values).
 */
export const diffOf = (error: object): string | undefined => {
  if (hasDiff(error)) {
    return Reflect.get(error, "diff") as string;
  }
  const { diff } = processError({
    actual: Reflect.get(error, "actual"),
    expected: Reflect.get(error, "expected"),
    showDiff: Reflect.get(error, "showDiff"),
    diffOptions: Reflect.get(error, "diffOptions"),
  }) as { diff?: unknown };
  return typeof diff === "string" ? diff : undefined;
};
