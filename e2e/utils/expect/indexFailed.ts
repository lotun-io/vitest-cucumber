// The check of `storybook dev`'s index that fails (a broken feature: the indexer throws, Storybook
// answers `index.json` with its error; `expect.storybook.ui.dev(…)` only, as a build that stops is
// `expect.storybook.ui.build(…)`'s `buildFailed`): a part of what it answered (`Then storybook dev's
// index fails with:`, a doc string), or a regular expression it matches (`Then storybook dev's index
// fails matching:`, `/…/flags`). Compared flat, as `./buildFailed.ts` compares a build's output: each
// run of whitespace one space.
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport, StorybookWorld } from "../../types/worlds.ts";
import { docString, regexOf } from "../gherkin.ts";

/** `storybook dev`'s index failed, its answer having `text` (or matching it), both flat. */
export const indexFailed = (text: string | RegExp): Check<"index"> => ({
  reads: "index",
  step:
    typeof text === "string"
      ? ["storybook dev's index fails with:", ...docString(text)]
      : ["storybook dev's index fails matching:", ...docString(String(text))],
});

/** `text` flat: each run of whitespace one space. */
const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/** What the failed index answered (it didn't fail: the stories it read, as the failure). */
const failedIndexOf = ({ indexError: answer, preview }: StorybookWorld) => {
  if (answer === undefined) {
    throw new Error(
      preview
        ? `storybook dev's index didn't fail; its stories: ${[...preview.stories.keys()].join(", ") || "none"}`
        : "no dev server before this step (`When I start its Storybook dev server`)",
    );
  }
  return { answer, flatAnswer: flat(answer) };
};

export const defineIndexFailed = ({ Then }: StorybookSupport) => {
  Then("storybook dev's index fails with:", ({ world, step }) => {
    const { answer, flatAnswer } = failedIndexOf(world);
    if (!flatAnswer.includes(flat(step.docString?.content ?? ""))) {
      throw new Error(
        `storybook dev's index doesn't have:\n${step.docString?.content ?? ""}\n\nits answer:\n${answer}`,
      );
    }
  });
  Then("storybook dev's index fails matching:", ({ world, step }) => {
    const { answer, flatAnswer } = failedIndexOf(world);
    const regex = regexOf(step.docString?.content ?? "");
    if (!regex.test(flatAnswer)) {
      throw new Error(
        `storybook dev's index doesn't match ${String(regex)}\n\nits answer:\n${answer}`,
      );
    }
  });
};
