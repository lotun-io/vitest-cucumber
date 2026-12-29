// The check of what `vitest list` prints: the collected tests it lists (those not skipped), by
// full name, and, if a case gives them, each one's line and tags. `Then the listed tests are:`, a
// table with only the columns some test of it gives.
import type { DataTable } from "@lotun/vitest-cucumber";
import type { Check, Placeholder } from "../../types/cases.ts";
import type { VitestSupport } from "../../types/worlds.ts";
import { row, tagsCell, tagsOf } from "../gherkin.ts";
import { checkFailed, runOf } from "../worlds.ts";

/**
 * What a case expects of a listed test: its line, its tags (in Vitest's order; `[]`: it has none),
 * or nothing.
 */
export interface ListedExpected {
  line?: number | Placeholder;
  tags?: string[];
}

const columns = {
  LINE: ({ line }) => (line === undefined ? "" : String(line)),
  TAGS: ({ tags }) => tagsCell(tags),
} satisfies Record<string, (expected: ListedExpected) => string>;

/** Every test `vitest list` lists, by its full name (`Feature > Scenario`). */
export const listed = (
  expected: Record<string, ListedExpected>,
): Check<"vitest"> => {
  const entries = Object.entries(expected);
  const used = Object.entries(columns).filter(([, read]) =>
    entries.some(([, expectation]) => read(expectation) !== ""),
  );
  return {
    reads: "vitest",
    step: [
      "the listed tests are:",
      row(["TEST", ...used.map(([column]) => column)]),
      ...entries.map(([name, expectation]) =>
        row([name, ...used.map(([, read]) => read(expectation))]),
      ),
    ],
  };
};

/** What differs between the table's tests and the listed ones: none if they match. */
const differencesOf = (table: DataTable, run: ReturnType<typeof runOf>) => {
  const listedTests = new Map(
    [...run.tests].filter(([, result]) => result.state !== "skipped"),
  );
  const differences: string[] = [];
  const expected = table.hashes();
  for (const { TEST = "", LINE = "", TAGS = "" } of expected) {
    const result = listedTests.get(TEST);
    if (!result) {
      differences.push(
        `"${TEST}": not listed${run.tests.has(TEST) ? " (skipped)" : ""}`,
      );
      continue;
    }
    if (LINE !== "" && String(result.line) !== LINE) {
      differences.push(
        `"${TEST}": at line ${String(result.line)}, expected ${LINE}`,
      );
    }
    if (TAGS !== "" && result.tags.join(" ") !== tagsOf(TAGS)) {
      differences.push(
        `"${TEST}": tagged "${result.tags.join(" ")}", expected "${tagsOf(TAGS)}"`,
      );
    }
  }
  const names = new Set(expected.map(({ TEST = "" }) => TEST));
  for (const name of listedTests.keys()) {
    if (!names.has(name)) {
      differences.push(`"${name}": listed, not expected`);
    }
  }
  return differences;
};

export const defineListed = ({ Then }: VitestSupport) => {
  Then("the listed tests are:", ({ world, step: { dataTable } }) => {
    const run = runOf(world);
    if (!dataTable) {
      throw new Error("the step needs a data table");
    }
    const differences = differencesOf(dataTable, run);
    if (differences.length > 0) {
      throw checkFailed(
        `the listed tests differ:\n  ${differences.join("\n  ")}`,
        run,
      );
    }
  });
};
