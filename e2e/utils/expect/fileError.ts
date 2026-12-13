// The check of a test file that failed on its own (a feature file that doesn't parse, its support
// code throwing as it loads, …): one of its errors' messages, whole (`Then the file "…" fails
// with:`, a doc string), or a regular expression it matches (`… fails with an error matching:`).
import type { Check } from "../cases.ts";
import { docString, quoted, regexOf } from "../gherkin.ts";
import { checkFailed, type E2ESupport, runOf, type World } from "../world.ts";

/** The file `file` (from the project's root) failed, an error of its own `error` (or matching it). */
export const fileError = (
  file: string,
  error: string | RegExp,
): Check<"vitest"> => ({
  reads: "vitest",
  step:
    typeof error === "string"
      ? [`the file ${quoted(file)} fails with:`, ...docString(error)]
      : [
          `the file ${quoted(file)} fails with an error matching:`,
          ...docString(String(error)),
        ],
});

export const defineFileError = ({ Then }: E2ESupport) => {
  /** Checks the file `file` failed with an error `matches` accepts (`what` says which). */
  const check = (
    world: World,
    file: string,
    what: string,
    matches: (message: string) => boolean,
  ) => {
    const run = runOf(world);
    const result = run.files.get(file);
    if (!result) {
      throw checkFailed(
        `no test file "${file}" ran (${[...run.files.keys()].join(", ") || "none"})`,
        run,
      );
    }
    if (result.state !== "failed" || !result.errors.some(matches)) {
      throw checkFailed(
        `the file "${file}" (${result.state}) has no error ${what}; its errors:\n${result.errors.join("\n---\n") || "none"}`,
        run,
      );
    }
  };
  Then("the file {string} fails with:", (world, file, { docString }) => {
    const expected = `${docString?.content ?? ""}`;
    check(
      world,
      file,
      `that is:\n${expected}`,
      (message) => message === expected,
    );
  });
  Then(
    "the file {string} fails with an error matching:",
    (world, file, { docString }) => {
      const regex = regexOf(docString?.content ?? "");
      check(world, file, `matching ${String(regex)}`, (message) =>
        regex.test(message),
      );
    },
  );
};
