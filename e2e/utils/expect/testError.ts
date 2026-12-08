// The check of a failed test's error: its message, whole (`Then the test "…" fails with:`, a doc
// string), or a regular expression it matches (`… fails with an error matching:`, `/…/flags`); or
// all of its errors, in order, each message whole (`… fails with the errors:`, a table).
import {
  checkFailed,
  type E2ESupport,
  runOf,
  type World,
} from "../../features/support/world.ts";
import type { Check } from "../cases.ts";
import { docString, quoted, regexOf, row } from "../gherkin.ts";

/** The test named `name` (its full name) failed, an error of it `error` (or matching it). */
export const testError = (
  name: string,
  error: string | RegExp,
): Check<"vitest"> => ({
  reads: "vitest",
  step:
    typeof error === "string"
      ? [`the test ${quoted(name)} fails with:`, ...docString(error)]
      : [
          `the test ${quoted(name)} fails with an error matching:`,
          ...docString(String(error)),
        ],
});

/** The test named `name` failed with `errors`, all of them, in order (each message whole). */
export const testErrors = (
  name: string,
  errors: readonly string[],
): Check<"vitest"> => ({
  reads: "vitest",
  step: [
    `the test ${quoted(name)} fails with the errors:`,
    row(["ERROR"]),
    ...errors.map((error) => row([error])),
  ],
});

export const defineTestError = ({ Then }: E2ESupport) => {
  /** Checks the test `name` failed with an error `matches` accepts (`what` says which). */
  const check = (
    world: World,
    name: string,
    what: string,
    matches: (message: string) => boolean,
  ) => {
    const run = runOf(world);
    const result = run.tests.get(name);
    if (!result) {
      throw checkFailed(`no test "${name}"`, run);
    }
    if (result.state !== "failed" || !result.errors.some(matches)) {
      throw checkFailed(
        `the test "${name}" (${result.state}) has no error ${what}; its errors:\n${result.errors.join("\n---\n") || "none"}`,
        run,
      );
    }
  };
  Then(
    "the test {string} fails with the errors:",
    (world, name, { dataTable }) => {
      const run = runOf(world);
      const result = run.tests.get(name);
      const expected = (dataTable?.raw() ?? [])
        .slice(1)
        .map(([error = ""]) => error);
      if (!result) {
        throw checkFailed(`no test "${name}"`, run);
      }
      if (
        result.state !== "failed" ||
        result.errors.join("\n---\n") !== expected.join("\n---\n")
      ) {
        throw checkFailed(
          `the test "${name}" (${result.state}) has the errors:\n${result.errors.join("\n---\n") || "none"}\nexpected:\n${expected.join("\n---\n")}`,
          run,
        );
      }
    },
  );
  Then("the test {string} fails with:", (world, name, { docString: text }) => {
    const expected = `${text ?? ""}`;
    check(
      world,
      name,
      `that is:\n${expected}`,
      (message) => message === expected,
    );
  });
  Then(
    "the test {string} fails with an error matching:",
    (world, name, { docString: text }) => {
      const regex = regexOf(text ?? "");
      check(world, name, `matching ${String(regex)}`, (message) =>
        regex.test(message),
      );
    },
  );
};
