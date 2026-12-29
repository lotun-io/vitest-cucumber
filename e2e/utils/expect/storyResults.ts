// The check of what Storybook's UI shows of a run started there (a case's `run`:
// `../../features/support/storybookRun.ts`): each story's result, every one it got, by the story's
// id: its status and, if a case gives one, its error (a part of it, or a regular expression it
// matches). Storybook finds a test's story by the id on the test and leaves out the stories not
// asked for: the run's tests themselves are its `expect.tests`. `Then Storybook shows the results:`,
// a row per story (none: `Then Storybook shows no result`). `expect.storybook.ui.run(…)`'s.
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport } from "../../types/worlds.ts";
import { errorCells, hasError, row } from "../gherkin.ts";
import { storyResultsOf } from "../worlds.ts";

/** What a case expects of a story's result: its status, or its status and its error. */
export type StoryResultExpected =
  | "passed"
  | "failed"
  | {
      status: "passed" | "failed";
      /** A part of its error, or a regular expression it matches. */
      error?: string | RegExp;
    };

/** Every story the run gave Storybook a result of, by its id, and that result. */
export const storyResults = (
  expected: Record<string, StoryResultExpected>,
): Check<"run"> => {
  const entries = Object.entries(expected).map(([id, expectation]) => {
    const { status, error } =
      typeof expectation === "string"
        ? { status: expectation, error: undefined }
        : expectation;
    return { id, status, ...errorCells(error) };
  });
  if (entries.length === 0) {
    return { reads: "run", step: ["Storybook shows no result"] };
  }
  const withPart = entries.some(({ part }) => part !== "");
  const withMatching = entries.some(({ matching }) => matching !== "");
  const cells = (id: string, status: string, part: string, matching: string) =>
    row([
      id,
      status,
      ...(withPart ? [part] : []),
      ...(withMatching ? [matching] : []),
    ]);
  return {
    reads: "run",
    step: [
      "Storybook shows the results:",
      cells("STORY", "STATUS", "ERROR", "ERROR MATCHING"),
      ...entries.map(({ id, status, part, matching }) =>
        cells(id, status, part, matching),
      ),
    ],
  };
};

/** Results as the failed check lists them. */
const listed = (results: ReturnType<typeof storyResultsOf>) =>
  [...results]
    .map(
      ([id, { status, error }]) =>
        `  ${id}: ${status}${error === "" ? "" : `\n    ${error.replaceAll("\n", "\n    ")}`}`,
    )
    .join("\n") || "  (none)";

export const defineStoryResults = ({ Then }: StorybookSupport) => {
  Then("Storybook shows no result", ({ world }) => {
    const results = storyResultsOf(world);
    if (results.size > 0) {
      throw new Error(`Storybook shows results:\n${listed(results)}`);
    }
  });
  Then("Storybook shows the results:", ({ world, step: { dataTable } }) => {
    const results = storyResultsOf(world);
    if (!dataTable) {
      throw new Error("the step needs a data table");
    }
    const rows = dataTable.hashes();
    const same =
      rows.length === results.size &&
      rows.every(
        ({
          STORY = "",
          STATUS = "",
          ERROR: part = "",
          "ERROR MATCHING": matching = "",
        }) => {
          const result = results.get(STORY);
          return (
            result?.status === STATUS &&
            hasError([result.error], { part, matching }) !== false
          );
        },
      );
    if (!same) {
      throw new Error(
        `Storybook shows the results:\n${listed(results)}\n\nexpected:\n${rows.map((expected) => `  ${Object.values(expected).filter(Boolean).join(" | ")}`).join("\n")}`,
      );
    }
  });
};
