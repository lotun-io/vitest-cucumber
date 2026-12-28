// Storybook: one story per id. Storybook makes a story's id from its meta's `id` and its export
// (`toId(meta id, storyNameFromExport(export))`, `<meta>--<story>`: case and punctuation dropped)
// and keeps one story per id (its index the first, its preview the last), so two of a feature's
// scenarios with one id (the same name, names differing in case or punctuation only, an Outline's
// rows its name doesn't tell apart) would be one story. Each is an error naming them and the id (a
// name to change, not a number added; node and browser mode run them as cucumber does). The ids
// are made by Storybook's own functions (`storybook/internal/csf`), as Storybook will make them.
// Main only.
import type {
  GherkinDocument,
  Scenario,
} from "@lotun/vitest-cucumber/@cucumber/messages";
import { exampleName } from "@lotun/vitest-cucumber/internal/core";
import { sanitize, storyNameFromExport, toId } from "../storybook.ts";
import type { Located, Place } from "../utils/errors.ts";
import type { FeaturePlaces } from "./featurePlaces.ts";

/**
 * The id Storybook gives the story exported as `exportName` by a feature's module titled `title`
 * (its meta's `id` is the title's: `./featureStories.ts`).
 */
export const storyIdOf = (title: string, exportName: string) =>
  toId(sanitize(title), storyNameFromExport(exportName));

/** A story of a feature's module: its export, the line it comes from, its name as shown. */
interface ModuleStory {
  export: string;
  line: number;
  name: string;
}

/**
 * What each line of `document` that a story comes from is: a scenario's keyword as written, an
 * Outline's row its language's `Example` keyword (as an unnamed row is named: the plugin's `featureTree.ts`).
 */
const kindsOf = (document: GherkinDocument) => {
  const kinds = new Map<number, string>();
  const example = exampleName(document.feature?.language ?? "en");
  const add = (scenario: Scenario | undefined) => {
    if (!scenario) {
      return;
    }
    kinds.set(scenario.location.line, scenario.keyword.trim());
    for (const examples of scenario.examples) {
      for (const row of examples.tableBody) {
        kinds.set(row.location.line, example);
      }
    }
  };
  for (const child of document.feature?.children ?? []) {
    add(child.scenario);
    for (const ruleChild of child.rule?.children ?? []) {
      add(ruleChild.scenario);
    }
  }
  return kinds;
};

/**
 * The errors of a feature file (its Gherkin `document`, its `places`) whose module's `stories` have
 * an id another has, under its `title`: one per id, a list of its stories, each at its line.
 */
export const sameIdErrorsOf = ({
  places: { positionOf },
  document,
  title,
  stories,
}: {
  places: FeaturePlaces;
  document: GherkinDocument;
  title: string;
  stories: readonly ModuleStory[];
}): Located[] => {
  const kinds = kindsOf(document);
  /** Each id's stories: what each is, where. */
  const byId = new Map<string, Place[]>();
  for (const story of stories) {
    const id = storyIdOf(title, story.export);
    byId.set(id, [
      ...(byId.get(id) ?? []),
      {
        what: `${kinds.get(story.line) ?? "Scenario"}: ${JSON.stringify(story.name)}`,
        position: positionOf(story.line),
      },
    ]);
  }
  return [...byId]
    .filter(([, same]) => same.length > 1)
    .map(([id, same]) => ({
      message: `${same.map(({ what }) => what).join(" and ")} have the same story id ${JSON.stringify(id)}, rename ${same.length > 2 ? "all but one" : "one"} of them`,
      places: same,
    }));
};
