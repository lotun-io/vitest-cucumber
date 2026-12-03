// A main error in the module that fails with it (a feature file's test module that can't be made:
// it doesn't parse, a tag Vitest can't take, anything main throws making it). The error crosses as
// text, never as an object: main formats it with Vitest's own printer, as the default reporter
// prints a test's error (`vitest.logger.formatError(…, { project, verbose: false, showCodeFrame:
// true })`: the reporter's `printError` with `verbose` its flag, false by default; `formatError`'s
// own default `showCodeFrame: false`), its causes as `Caused by: …` with their frames from the root.
// It's formatted as a test's error is: Vitest's copy of it (`serializeError`, the worker's
// `serializeValue`: its fields kept, a cause's printed as "Serialized Error" whatever `verbose`
// says, the user's call 2026-12-03; the printer renames each cause it prints in place, `Caused by:
// <name>`, so never the original), without colors (the text is the worker's error's
// message: a JSON or JUnit report would keep the codes). The module makes it again with that text,
// its name the original's, and no stack (`stack: ""`: no frame for a host to map; its own would be
// the module's first line, which Vitest reads as the feature file's and shows as its code frame),
// thrown in a `describe`'s body: thrown as the module is imported, Vitest's browser tester wraps it
// ("Failed to import test file", ours its cause), while the runner takes a suite's error as the
// file's own in a worker and in a page alike. Main's.
import { serializeError } from "@vitest/utils/error";
import { stripVTControlCharacters } from "node:util";
import type { TestProject, Vitest } from "vitest/node";
import { stringify } from "./stringify.ts";

/** Formats an error as text, as Vitest's reporter prints it (`vitestPrinter`). */
export type ErrorPrinter = (error: unknown) => string;

/**
 * Vitest's printer for `project`'s errors: the text it prints for `error` (`formatError`), colors
 * left out, its first line's `<name>: ` too (the error made again prints its own name).
 */
export const vitestPrinter =
  (vitest: Vitest, project: TestProject): ErrorPrinter =>
  (error) => {
    const { output } = vitest.logger.formatError(serializeError(error), {
      project,
      verbose: false,
      showCodeFrame: true,
    });
    const text = stripVTControlCharacters(output).trimEnd();
    const name = error instanceof Error ? error.name : "";
    return name && text.startsWith(`${name}: `)
      ? text.slice(name.length + 2)
      : text;
  };

/**
 * The code of a test module that fails with `error` and no tests: a suite whose body throws it, made
 * again from its text (`print`), its name, no stack. The suite's name is never shown: no suite is
 * made, its body throws first.
 */
export const failingSuiteCode = (error: unknown, print: ErrorPrinter) => {
  const name = error instanceof Error ? error.name : "Error";
  return [
    `import { describe } from "vitest";`,
    `describe("feature", () => {`,
    `  throw Object.assign(new Error(${stringify(print(error))}), { name: ${stringify(name)}, stack: "" });`,
    "});",
  ].join("\n");
};
