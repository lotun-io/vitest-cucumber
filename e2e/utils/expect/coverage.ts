// The check of Vitest's coverage of a file, as its json reporter writes it
// (`coverage/coverage-final.json`, at the project's root): each line a statement starts on, its hits
// (its statements' most). `Then the coverage of "…" is:`, a table.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Check } from "../../types/cases.ts";
import type { VitestSupport } from "../../types/worlds.ts";
import { quoted, row } from "../gherkin.ts";
import { checkFailed, runOf } from "../worlds.ts";

/** The coverage of `file` (from the project's root): each statement's line, its hits. */
export const coverage = (
  file: string,
  hits: Record<number, number>,
): Check<"vitest"> => ({
  reads: "vitest",
  step: [
    `the coverage of ${quoted(file)} is:`,
    row(["LINE", "HITS"]),
    ...Object.entries(hits).map(([line, count]) => row([line, String(count)])),
  ],
});

/** A file's coverage as the json reporter writes it (the part read). */
interface FileCoverage {
  statementMap: Record<string, { start: { line: number } }>;
  s: Record<string, number>;
}

export const defineCoverage = ({ Then }: VitestSupport) => {
  Then(
    "the coverage of {string} is:",
    async ({ world, step: { dataTable } }, file) => {
      const run = runOf(world);
      const report = JSON.parse(
        await readFile(
          path.join(run.dir, "coverage/coverage-final.json"),
          "utf8",
        ).catch(() => "{}"),
      ) as Record<string, FileCoverage>;
      const covered = report[path.join(run.dir, file)];
      if (!covered) {
        throw checkFailed(
          `no coverage of "${file}" (${Object.keys(report).join(", ") || "no report"})`,
          run,
        );
      }
      const lines = new Map<number, number>();
      for (const [id, { start }] of Object.entries(covered.statementMap)) {
        lines.set(
          start.line,
          Math.max(lines.get(start.line) ?? 0, covered.s[id] ?? 0),
        );
      }
      const actual = [...lines]
        .sort(([a], [b]) => a - b)
        .map(([line, count]) => `${String(line)}: ${String(count)}`)
        .join("\n");
      const expected = (dataTable?.hashes() ?? [])
        .map(({ LINE = "", HITS = "" }) => `${LINE}: ${HITS}`)
        .join("\n");
      if (actual !== expected) {
        throw checkFailed(
          `the coverage of "${file}" (line: hits) is:\n${actual}\nexpected:\n${expected}`,
          run,
        );
      }
    },
  );
};
