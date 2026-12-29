// The check of a run's tests: every test it has, by its full name, its state, and, if a case
// gives them, its error (a part of its message, or a regular expression), its line, its tags, a
// skipped test's note (whole).
// `Then the tests are:`, a table with only the columns some test of it gives (none: `Then no test
// ran`).
import type { DataTable } from "@lotun/vitest-cucumber";
import type { Check, Placeholder, State } from "../../types/cases.ts";
import type { VitestSupport } from "../../types/worlds.ts";
import { errorCells, hasError, row, tagsCell, tagsOf } from "../gherkin.ts";
import { checkFailed, runOf } from "../worlds.ts";

/** What a case expects of a test: its state, or its state and more. */
export type TestExpected =
  | State
  | Placeholder
  | {
      state: State | Placeholder;
      /** A part of an error's message, or a regular expression one matches. */
      error?: string | RegExp;
      line?: number | Placeholder;
      /** Its tags, in Vitest's order (`[]`: it has none). */
      tags?: string[];
      /** A skipped test's note, whole. */
      note?: string;
    };

/** The table's optional columns, each read from a test's expectation. */
const columns = {
  ERROR: ({ error }) => errorCells(error).part,
  "ERROR MATCHING": ({ error }) => errorCells(error).matching,
  LINE: ({ line }) => (line === undefined ? "" : String(line)),
  TAGS: ({ tags }) => tagsCell(tags),
  NOTE: ({ note }) => note ?? "",
} satisfies Record<string, (expected: Exclude<TestExpected, string>) => string>;

/**
 * Every test the run has, by its full name (`Feature > Scenario`), and what's expected of it; none
 * (`{}`): `Then no test ran`.
 */
export const tests = (
  expected: Record<string, TestExpected>,
): Check<"vitest"> => {
  if (Object.keys(expected).length === 0) {
    return {
      reads: "vitest",
      step: ["no test ran"],
    };
  }
  const entries = Object.entries(expected).map(
    ([name, expectation]) =>
      [
        name,
        typeof expectation === "string" ? { state: expectation } : expectation,
      ] as const,
  );
  const used = Object.entries(columns).filter(([, read]) =>
    entries.some(([, expectation]) => read(expectation) !== ""),
  );
  return {
    reads: "vitest",
    step: [
      "the tests are:",
      row(["TEST", "STATE", ...used.map(([column]) => column)]),
      ...entries.map(([name, expectation]) =>
        row([
          name,
          expectation.state,
          ...used.map(([, read]) => read(expectation)),
        ]),
      ),
    ],
  };
};

/** What differs between the table's tests and the run's: none if they match. */
const differencesOf = (table: DataTable, run: ReturnType<typeof runOf>) => {
  const differences: string[] = [];
  const expected = table.hashes();
  for (const {
    TEST = "",
    STATE = "",
    ERROR = "",
    "ERROR MATCHING": MATCHING = "",
    LINE = "",
    TAGS = "",
    NOTE = "",
  } of expected) {
    const result = run.tests.get(TEST);
    if (!result) {
      differences.push(`"${TEST}": no such test`);
      continue;
    }
    if (result.state !== STATE) {
      differences.push(
        `"${TEST}": ${result.state}, expected ${STATE}${result.errors.length > 0 ? `\n    ${result.errors.join("\n    ")}` : ""}`,
      );
    }
    if (
      hasError(result.errors, { part: ERROR, matching: MATCHING }) === false
    ) {
      differences.push(
        `"${TEST}": no error matching ${ERROR || MATCHING} (${result.errors.join(" / ") || "no error"})`,
      );
    }
    if (LINE !== "" && String(result.line) !== LINE) {
      differences.push(
        `"${TEST}": at line ${String(result.line)}, expected ${LINE}`,
      );
    }
    if (NOTE !== "" && result.note !== NOTE) {
      differences.push(
        `"${TEST}": noted ${result.note === undefined ? "nothing" : `"${result.note}"`}, expected "${NOTE}"`,
      );
    }
    if (TAGS !== "" && result.tags.join(" ") !== tagsOf(TAGS)) {
      differences.push(
        `"${TEST}": tagged "${result.tags.join(" ")}", expected "${tagsOf(TAGS)}"`,
      );
    }
  }
  const names = new Set(expected.map(({ TEST = "" }) => TEST));
  for (const name of run.tests.keys()) {
    if (!names.has(name)) {
      differences.push(`"${name}": a test not expected`);
    }
  }
  return differences;
};

export const defineTests = ({ Then }: VitestSupport) => {
  Then("no test ran", ({ world }) => {
    const run = runOf(world);
    if (run.tests.size > 0) {
      throw checkFailed(`tests ran: ${[...run.tests.keys()].join(", ")}`, run);
    }
  });
  Then("the tests are:", ({ world, step: { dataTable } }) => {
    const run = runOf(world);
    if (!dataTable) {
      throw new Error("the step needs a data table");
    }
    const differences = differencesOf(dataTable, run);
    if (differences.length > 0) {
      throw checkFailed(
        `the tests differ:\n  ${differences.join("\n  ")}`,
        run,
      );
    }
  });
};
