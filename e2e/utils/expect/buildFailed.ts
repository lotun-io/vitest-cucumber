// The check of a `storybook build` that failed (a broken feature: the indexer throws, the build
// stops; `expect.storybook.ui.build(…)` only, a build failing as a whole): a part of what it printed (`Then
// storybook build fails with:`, a doc string), or a regular expression it matches (`Then storybook
// build fails matching:`, `/…/flags`). Compared flat: Storybook prints its messages wrapped to its
// width behind a `│` gutter (`can't be linked to\n│  stories`; on Windows an ASCII `|` starting the
// line), a wrap no different from a line break, so the output's and the text's every gutter and
// run of whitespace is one space.
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport, StorybookWorld } from "../../types/worlds.ts";
import { docString, regexOf } from "../gherkin.ts";

/** `storybook build` failed, its output having `text` (or matching it), both flat. */
export const buildFailed = (text: string | RegExp): Check<"build"> => ({
  reads: "build",
  step:
    typeof text === "string"
      ? ["storybook build fails with:", ...docString(text)]
      : ["storybook build fails matching:", ...docString(String(text))],
});

/** `text` flat: each run of whitespace and Storybook's gutters (`│`, a line's `|`) one space. */
const flat = (text: string) =>
  text
    .replace(/(^|\n)[ \t]*\|(?=\s|$)/g, "$1")
    .replace(/[\s│]+/g, " ")
    .trim();

/** What the failed build printed (it built: the stories it read, as the failure). */
const failedBuildOf = ({ buildError: output, preview }: StorybookWorld) => {
  if (output === undefined) {
    throw new Error(
      preview
        ? `storybook build built; its stories: ${[...preview.stories.keys()].join(", ") || "none"}`
        : "no build before this step (`When I build its Storybook`)",
    );
  }
  return { output, flatOutput: flat(output) };
};

export const defineBuildFailed = ({ Then }: StorybookSupport) => {
  Then("storybook build fails with:", ({ world, step }) => {
    const { output, flatOutput } = failedBuildOf(world);
    if (!flatOutput.includes(flat(step.docString?.content ?? ""))) {
      throw new Error(
        `storybook build's output doesn't have:\n${step.docString?.content ?? ""}\n\nits output:\n${output}`,
      );
    }
  });
  Then("storybook build fails matching:", ({ world, step }) => {
    const { output, flatOutput } = failedBuildOf(world);
    const regex = regexOf(step.docString?.content ?? "");
    if (!regex.test(flatOutput)) {
      throw new Error(
        `storybook build's output doesn't match ${String(regex)}\n\nits output:\n${output}`,
      );
    }
  });
};
