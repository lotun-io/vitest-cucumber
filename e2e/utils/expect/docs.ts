// The check of a docs page's features (`storybook build`'s and `storybook dev`'s:
// `../../features/support/storybookDocs.ts`): the features the addon's `<Features />` draws on it,
// each its Gherkin with its highlights `{<class>:<text>}`, in order, every one of them, under their
// heading or none (the block's `title`: `Then its docs page "<id>" shows, under "Behavior":` or
// `… shows, without a heading:`, a doc string, the features apart by a `---` line; `… shows no
// features`), and its page not reloaded since its last read (`storybook dev`: a save reaches an
// open docs page by a hot update). Storybook's UI's (`expect.storybook.ui(…)`, `.ui.dev(…)`).
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport, StorybookWorld } from "../../types/worlds.ts";
import { docString, quoted } from "../gherkin.ts";
import { previewOf } from "../worlds.ts";

/** The line between two features in the step's doc string. */
const between = "\n---\n";

/**
 * Docs page `id` (its docs entry's id: `button--docs`) shows `features`, in order, under `heading`
 * (`false`: none; the block's default title unless given).
 */
export const docs = (
  id: string,
  features: readonly string[],
  heading: string | false = "Behavior",
): Check<"storybook"> => ({
  reads: "storybook",
  step:
    features.length === 0
      ? [`its docs page ${quoted(id)} shows no features`]
      : [
          heading === false
            ? `its docs page ${quoted(id)} shows, without a heading:`
            : `its docs page ${quoted(id)} shows, under ${quoted(heading)}:`,
          ...docString(
            features
              .map((feature) => feature.replace(/^\n+/, "").replace(/\n+$/, ""))
              .join(between),
          ),
        ],
});

export const defineDocs = ({ Then }: StorybookSupport) => {
  const check = (
    world: StorybookWorld,
    id: string,
    expected: readonly string[],
    heading?: string,
  ) => {
    const preview = previewOf(world);
    const result = preview.docs.get(id);
    if (!result) {
      throw new Error(
        `no docs page "${id}" (the pages: ${[...preview.docs.keys()].join(", ") || "none"})`,
      );
    }
    if (result.reloaded) {
      throw new Error(`the docs page "${id}" reloaded since its last read`);
    }
    const actual = result.features.map((feature) =>
      feature.replace(/\n+$/, ""),
    );
    if (expected.length > 0 && result.heading !== heading) {
      throw new Error(
        `the docs page "${id}"'s features are ${result.heading === undefined ? "without a heading" : `under "${result.heading}"`}, expected ${heading === undefined ? "none" : `"${heading}"`}`,
      );
    }
    if (actual.join(between) !== expected.join(between)) {
      throw new Error(
        `the docs page "${id}" shows:\n${actual.join(between) || "no features"}\n\nexpected:\n${expected.join(between) || "no features"}`,
      );
    }
  };
  Then(
    "its docs page {string} shows, under {string}:",
    ({ world, docString }, id, heading) => {
      check(world, id, (docString?.content ?? "").split(between), heading);
    },
  );
  Then(
    "its docs page {string} shows, without a heading:",
    ({ world, docString }, id) => {
      check(world, id, (docString?.content ?? "").split(between));
    },
  );
  Then("its docs page {string} shows no features", ({ world }, id) => {
    check(world, id, []);
  });
};
