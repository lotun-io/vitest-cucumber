// A main error in the module that fails with it (a feature file's test module that can't be made:
// it doesn't parse, a tag Vitest can't take, anything main throws making it). The error crosses as
// text, never as an object: main formats it with Vitest's own printer, as the default reporter
// prints a test's error (`vitest.logger.formatError(…, { project, verbose: false, showCodeFrame:
// true })`: the reporter's `printError` with `verbose` its flag, false by default; `formatError`'s
// own default `showCodeFrame: false`), its causes as `Caused by: …` with their frames from the root.
// It's formatted as a test's error is: Vitest's copy of it (the worker's `serializeValue`: its
// fields kept, a cause's printed as "Serialized Error" whatever `verbose` says, the user's call
// 2026-12-03; the printer renames each cause it prints in place, `Caused by: <name>`, so never the
// original), by the plugin's tree (`../../utils/errorTree.ts`: Vitest prints each error with its
// cause chain, an AggregateError's members follow under `Caused by errors:`, each printed the same
// way without a code frame; a cycle cut), without colors (the text is the worker's error's
// message: a JSON or JUnit report would keep the codes). The module makes it again with that text,
// its name the original's, and no stack (`stack: ""`: no frame for a host to map; its own would be
// the module's first line, which Vitest reads as the feature file's and shows as its code frame),
// unless the error is about a place of its file (`thrownAt`: a tag that can't be read): it's made
// at that line and column of the module, which has no source map, so Vitest reads its frame as
// the feature file's own place and shows it as the code frame (but on the file's first line,
// where the module's `describe` opens: no frame), thrown in a `describe`'s body: thrown as the module is imported, Vitest's browser tester wraps it
// ("Failed to import test file", ours its cause), while the runner takes a suite's error as the
// file's own in a worker and in a page alike. Main's.
import { stripVTControlCharacters } from "node:util";
import type { TestProject, Vitest } from "vitest/node";
import { errorText } from "../../utils/errorTree.ts";
import { stringify } from "./stringify.ts";

/** Formats an error as text, as Vitest's reporter prints it (`vitestPrinter`). */
export type ErrorPrinter = (error: unknown) => Promise<string>;

/**
 * Vitest's printer for `project`'s errors: the text it prints for `error` and its tree
 * (`formatError` for each error and its chain, the first one's code frame only), colors left out,
 * its first line's `<name>: ` too (the error made again prints its own name).
 */
export const vitestPrinter =
  (vitest: Vitest, project: TestProject): ErrorPrinter =>
  async (error) => {
    const output = await errorText(error, (each, { codeFrame }) =>
      Promise.resolve(
        vitest.logger.formatError(each, {
          project,
          verbose: false,
          showCodeFrame: codeFrame,
        }).output,
      ),
    );
    const text = stripVTControlCharacters(output).trimEnd();
    const name = error instanceof Error ? error.name : "";
    return name && text.startsWith(`${name}: `)
      ? text.slice(name.length + 2)
      : text;
  };

/** A place in a feature file (1-based). */
interface Place {
  line: number;
  column: number;
}

/** The place each error thrown at one is about (`thrownAt`). */
const places = new WeakMap<object, Place>();

/** `error`, about `place` of its feature file: its failing module throws it there. */
export const thrownAt = <E extends Error>(error: E, place: Place) => {
  places.set(error, place);
  return error;
};

/**
 * The code of a test module that fails with `error` and no tests: a suite whose body throws it, made
 * again from its text (`print`), its name, no stack; at its place (`thrownAt`), its own stack, the
 * error made at that line and column. The suite's name is never shown: no suite is made, its body
 * throws first.
 */
export const failingSuiteCode = async (error: unknown, print: ErrorPrinter) => {
  const name = error instanceof Error ? error.name : "Error";
  const opening = `import { describe } from "vitest"; describe("feature", () => {`;
  const made = `new Error(${stringify(await print(error))})`;
  const place =
    typeof error === "object" && error ? places.get(error) : undefined;
  if (place && place.line > 1) {
    return [
      `${opening} throw Object.assign(`,
      ...Array.from({ length: place.line - 2 }, () => ""),
      `${" ".repeat(place.column - 1)}${made}, { name: ${stringify(name)} });`,
      "});",
    ].join("\n");
  }
  return [
    `import { describe } from "vitest";`,
    `describe("feature", () => {`,
    `  throw Object.assign(${made}, { name: ${stringify(name)}, stack: "" });`,
    "});",
  ].join("\n");
};
