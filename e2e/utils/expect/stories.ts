// The check of Storybook's preview's stories (`storybook build`'s, the `storybook-ui-build` mode:
// `../../features/support/storybookPreview.ts`):
// every feature story it has, by its id, its status, its top-level steps (each Gherkin step, `✓` or
// `✗`, in order, all of them), if a case gives them its tags (the index's: `dev` its place in the
// sidebar, `test` its story test, the user's; `play-fn` left out, every feature story has it) and,
// if a case gives one, its error (a part of a message, or a regular expression one matches).
// `Then its stories show:`, a row per step: a story's first row its id, status, tags and error, its
// other rows its other steps. Storybook's UI's (`expect.storybook.ui(…)`, `.ui.build(…)`), never
// Vitest's: a case's story tests are its `expect.tests`.
import type { DataTable } from "@lotun/vitest-cucumber";
import type { Check, Placeholder } from "../../types/cases.ts";
import type { StoryResult } from "../../types/results.ts";
import type { StorybookSupport } from "../../types/worlds.ts";
import { errorCells, hasError, row } from "../gherkin.ts";
import { previewOf } from "../worlds.ts";

/** What a case expects of a story. */
export interface StoryExpected {
  /** Its status, or an outline's column (`<story>`). */
  status: StoryResult["status"] | Placeholder;
  /**
   * Its tags in the index, in any order, `play-fn` left out: if one story gives them, every story's
   * are compared.
   */
  tags?: string[];
  /** Its top-level steps, all of them, in order: `✓ Given …`, `✗ Then …`. */
  steps: string[];
  /** A part of an error's message, or a regular expression one matches. */
  error?: string | RegExp;
}

/** Tags as a cell: in the index's order, `play-fn` left out. */
const tagsCell = (tags: readonly string[]) =>
  tags.filter((tag) => tag !== "play-fn").join(", ");

/** Every feature story Storybook's UI has, by its id, and what's expected of it. */
export const stories = (
  expected: Record<string, StoryExpected>,
): Check<"storybook"> => {
  const entries = Object.entries(expected);
  const withTags = entries.some(([, { tags }]) => tags !== undefined);
  const errors = entries.map(([, { error }]) => errorCells(error));
  const withPart = errors.some(({ part }) => part !== "");
  const withMatching = errors.some(({ matching }) => matching !== "");
  const cells = (
    story: string,
    status: string,
    tags: string,
    step: string,
    part: string,
    matching: string,
  ) =>
    row([
      story,
      status,
      ...(withTags ? [tags] : []),
      step,
      ...(withPart ? [part] : []),
      ...(withMatching ? [matching] : []),
    ]);
  return {
    reads: "storybook",
    step: [
      "its stories show:",
      cells("STORY", "STATUS", "TAGS", "STEPS", "ERROR", "ERROR MATCHING"),
      ...entries.flatMap(([id, { status, tags = [], steps }], index) => {
        const [first = "", ...others] = steps;
        const { part = "", matching = "" } = errors[index] ?? {};
        return [
          cells(id, status, tagsCell(tags), first, part, matching),
          ...others.map((step) => cells("", "", "", step, "", "")),
        ];
      }),
    ],
  };
};

/** A story as the table expects it (`tags` none: the table has no TAGS column). */
interface Expected {
  status: string;
  tags: string | undefined;
  steps: string[];
  /** The error it expects (`errorCells`): a part of a message, or a regular expression. */
  error: { part: string; matching: string };
}

/** The table's stories: a row with an id starts one, its other rows its other steps. */
const expectedOf = (table: DataTable) => {
  const expected = new Map<string, Expected>();
  let current: Expected | undefined;
  for (const {
    STORY = "",
    STATUS = "",
    TAGS,
    STEPS = "",
    ERROR = "",
    "ERROR MATCHING": MATCHING = "",
  } of table.hashes()) {
    if (STORY !== "") {
      current = {
        status: STATUS,
        tags: TAGS,
        steps: [],
        error: { part: ERROR, matching: MATCHING },
      };
      expected.set(STORY, current);
    }
    if (!current) {
      throw new Error("the stories' table starts with a row without a story");
    }
    if (STEPS !== "") {
      current.steps.push(STEPS);
    }
  }
  return expected;
};

/** Tags written in a cell, sorted (the cell's order is free). */
const sortedTags = (cell: string) =>
  cell
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "")
    .sort()
    .join(", ");

/** A story's result as the table's rows would write it. */
const asRows = (id: string, { status, tags, steps, errors }: StoryResult) =>
  [
    `  ${id}: ${status} (${tagsCell(tags) || "no tags"})`,
    ...steps.map((step) => `    ${step}`),
    ...errors.map(
      (error) => `    error: ${error.replaceAll("\n", "\n           ")}`,
    ),
  ].join("\n");

export const defineStories = ({ Then }: StorybookSupport) => {
  Then("its stories show:", ({ world, step: { dataTable } }) => {
    const preview = previewOf(world);
    if (!dataTable) {
      throw new Error("`its stories show:` takes a table");
    }
    const expected = expectedOf(dataTable);
    const differences: string[] = [];
    for (const id of preview.stories.keys()) {
      if (!expected.has(id)) {
        differences.push(`"${id}": a story the table doesn't list`);
      }
    }
    for (const [id, { status, tags, steps, error }] of expected) {
      const result = preview.stories.get(id);
      if (!result) {
        differences.push(`"${id}": no such story`);
        continue;
      }
      if (result.status !== status) {
        differences.push(`"${id}": ${result.status}, expected ${status}`);
      }
      if (
        tags !== undefined &&
        sortedTags(tagsCell(result.tags)) !== sortedTags(tags)
      ) {
        differences.push(
          `"${id}": its tags are ${tagsCell(result.tags) || "none"}, expected ${tags || "none"}`,
        );
      }
      if (result.steps.join("\n") !== steps.join("\n")) {
        differences.push(
          `"${id}": its steps are\n    ${result.steps.join("\n    ") || "none"}\n  expected\n    ${steps.join("\n    ") || "none"}`,
        );
      }
      if (hasError(result.errors, error) === false) {
        differences.push(
          `"${id}": no error matching ${error.part || error.matching} (${result.errors.join(" / ") || "no error"})`,
        );
      }
    }
    if (differences.length > 0) {
      throw new Error(
        `the stories differ:\n${differences.join("\n")}\n\nthe stories read:\n${[
          ...preview.stories,
        ]
          .map(([id, result]) => asRows(id, result))
          .join("\n")}`,
      );
    }
  });
};
