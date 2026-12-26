// The check of a story's console in Storybook's preview (`storybook build`'s, the `storybook-ui-build`
// mode: `../../features/support/storybookPreview.ts`): all of it, from the story's selection to its
// end, as `StoryResult`'s `console` writes it (a group `▼ <label>`, what's in it two spaces deeper,
// an error its header and its causes' `Caused by:` lines), where the addon logs what Storybook's
// own log of a failure leaves out (an AggregateError's members, a cause chain cut where it
// repeats). `Then the console of the story "…" shows:`, a doc string.
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport } from "../../types/worlds.ts";
import { docString, quoted } from "../gherkin.ts";
import { previewOf } from "../worlds.ts";

/** The console of the story `id` is `text`'s lines. */
export const storyConsole = (id: string, text: string): Check<"storybook"> => ({
  reads: "storybook",
  step: [
    `the console of the story ${quoted(id)} shows:`,
    ...docString(text.replace(/^\n+/, "").replace(/\n+$/, "")),
  ],
});

/** `lines`, each indented, for a message. */
const indented = (lines: readonly string[]) =>
  lines.map((line) => `    ${line}`).join("\n") || "    (nothing)";

export const defineStoryConsole = ({ Then }: StorybookSupport) => {
  Then(
    "the console of the story {string} shows:",
    ({ world, docString }, id) => {
      const result = previewOf(world).stories.get(id);
      if (!result) {
        throw new Error(`"${id}": no such story`);
      }
      const expected = (docString?.content ?? "").split("\n");
      if (result.console.join("\n") !== expected.join("\n")) {
        throw new Error(
          `the console of "${id}" is\n${indented(result.console)}\nexpected\n${indented(expected)}`,
        );
      }
    },
  );
};
