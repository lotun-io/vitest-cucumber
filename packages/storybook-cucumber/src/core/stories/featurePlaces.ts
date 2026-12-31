// A feature file's places, as its errors name them: each line a Gherkin node starts on, its
// position (the node's column: Vitest's code frame points at it) and what's written there (a step,
// its keyword and text; the feature, a rule, a background, a scenario, an Examples table, its
// keyword and name; an Examples row, its cells). Main only.
import type {
  GherkinDocument,
  Step,
  TableRow,
} from "@lotun/vitest-cucumber/@cucumber/messages";
import type { Position } from "@lotun/vitest-cucumber/internal/core";
import type { Place } from "../utils/errors.ts";
import { gherkinChildren } from "./gherkinChildren.ts";

/** A node's location: its line and column. */
interface Location {
  line: number;
  column?: number;
}

/** What a keyword and a name write: `Scenario: Adding`, `Background:`. */
const named = ({ keyword, name }: { keyword: string; name: string }) =>
  `${keyword}:${name === "" ? "" : ` ${name}`}`;

/** The places of feature file `file` (absolute), from its Gherkin `document`. */
export const featurePlacesOf = (file: string, document: GherkinDocument) => {
  const nodes = new Map<number, { column: number; what: string }>();
  const add = ({ line, column = 1 }: Location, what: string) => {
    if (!nodes.has(line)) {
      nodes.set(line, { column, what });
    }
  };
  const steps = (each: readonly Step[]) => {
    for (const step of each) {
      add(step.location, `${step.keyword.trim()} ${step.text}`);
    }
  };
  const rows = (each: readonly TableRow[]) => {
    for (const row of each) {
      add(
        row.location,
        `| ${row.cells.map(({ value }) => value).join(" | ")} |`,
      );
    }
  };
  if (document.feature) {
    add(document.feature.location, named(document.feature));
  }
  for (const { background, scenario, rule } of gherkinChildren(document)) {
    for (const written of [background, scenario, rule]) {
      if (written) {
        add(written.location, named(written));
      }
    }
    steps((background ?? scenario)?.steps ?? []);
    for (const examples of scenario?.examples ?? []) {
      add(examples.location, named(examples));
      rows([
        ...(examples.tableHeader ? [examples.tableHeader] : []),
        ...examples.tableBody,
      ]);
    }
  }
  /** Line `line`'s position: its node's column, else its start. */
  const positionOf = (line: number): Position => ({
    file,
    line,
    column: nodes.get(line)?.column ?? 1,
  });
  /** Line `line` as a place: what's written there, its position. */
  const placeOf = (line: number): Place => ({
    what: nodes.get(line)?.what ?? `line ${String(line)}`,
    position: positionOf(line),
  });
  return { positionOf, placeOf };
};

/** A feature file's places (`featurePlacesOf`). */
export type FeaturePlaces = ReturnType<typeof featurePlacesOf>;
