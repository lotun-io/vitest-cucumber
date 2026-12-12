import { describe, expect, test } from "vitest";
import {
  locatedError,
  locatedErrors,
  withoutFrames,
} from "../../utils/errors.ts";
import { indexingError } from "../indexingError.ts";

const at = (file: string, line: number, column: number) => ({
  file: `/p/${file}`,
  line,
  column,
});

describe("an error as Storybook's process shows it", () => {
  test("a list: each member, its places under it (a list member's each), its cause after them", () => {
    const error = locatedErrors("feature file can't be linked to stories", [
      {
        message: "Given can't be defined",
        at: at("steps.ts", 2, 1),
        cause: withoutFrames(new Error("a reason\nover two lines")),
      },
      {
        message: "the step matches 2 Storybook steps",
        places: [
          { what: 'Given("a")', position: at("steps.ts", 3, 1) },
          { what: "Given a", position: at("features/a.feature", 5, 5) },
        ],
      },
    ]);
    const shown = indexingError(error, "/p");
    expect(shown.message).toBe(
      [
        "[@lotun/storybook-cucumber] feature file can't be linked to stories",
        "  - Given can't be defined",
        "    steps.ts:2:1",
        "    Caused by: Error: a reason",
        "    over two lines",
        "  - the step matches 2 Storybook steps",
        "    steps.ts:3:1",
        "    features/a.feature:5:5",
      ].join("\n"),
    );
    // Its places are in its text: no frames.
    expect(shown.stack).toBe("");
  });

  test("one error at a place: its place under it", () => {
    const shown = indexingError(
      locatedError("the file can't be read", at("steps.ts", 1, 1)),
      "/p",
    );
    expect(shown.message).toBe(
      "[@lotun/storybook-cucumber] the file can't be read\n  steps.ts:1:1",
    );
  });

  test("an error with nothing to add (a bug's): as it is, its frames its own", () => {
    const error = new Error("boom");
    expect(indexingError(error, "/p")).toBe(error);
  });
});
