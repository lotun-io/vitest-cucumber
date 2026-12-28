// A feature file's Vitest tests, built from its Gherkin document and pickles, grouped as cucumber's
// formatters group them: a suite per feature, rule and scenario outline, a test per scenario and
// example, each on its Gherkin line (Vitest's `file:line` filters pick the tests cucumber's would).
// An empty name has a fallback: an unnamed feature has no suite (its children under the file); a
// rule, a scenario or an outline is named by its keyword as written; an unnamed example by its
// language's `Example` keyword (Gherkin's primary scenario keyword, first in each dialect's list).
// Main only.
import { dialects } from "@cucumber/gherkin";
import type {
  GherkinDocument,
  Location,
  Pickle,
  Rule,
  Scenario,
} from "@cucumber/messages";
import type { FeatureSuite } from "../../types/feature.ts";

const suite = (
  name: string,
  keyword: string,
  { line, column = 1 }: Location,
): FeatureSuite => ({
  name,
  keyword,
  line,
  column,
  children: [],
});

/** An unnamed example's name: its language's `Example` keyword. */
export const exampleName = (language: string) =>
  dialects[language]?.scenario[0] ?? "Example";

export const featureTree = (
  gherkinDocument: GherkinDocument | undefined,
  pickles: readonly Pickle[],
): FeatureSuite => {
  const feature = gherkinDocument?.feature;
  const root = suite(
    feature?.name ?? "",
    feature?.keyword ?? "Feature",
    feature?.location ?? { line: 1 },
  );
  /** Each scenario by its id, with its rule if it has one. */
  const scenarios = new Map<string, { scenario: Scenario; rule?: Rule }>();
  for (const { scenario, rule } of feature?.children ?? []) {
    if (scenario) {
      scenarios.set(scenario.id, { scenario });
    }
    for (const child of rule?.children ?? []) {
      if (child.scenario) {
        scenarios.set(child.scenario.id, { scenario: child.scenario, rule });
      }
    }
  }
  /** Suites by their Gherkin node's id: the tests of one rule or outline share it. */
  const suites = new Map<string, FeatureSuite>();
  const suiteOf = (
    parent: FeatureSuite,
    node: { id: string; keyword: string; name: string; location: Location },
  ) => {
    let child = suites.get(node.id);
    if (!child) {
      child = suite(node.name || node.keyword, node.keyword, node.location);
      suites.set(node.id, child);
      parent.children.push(child);
    }
    return child;
  };
  for (const pickle of pickles) {
    const [scenarioId = "", exampleId] = pickle.astNodeIds;
    const found = scenarios.get(scenarioId);
    if (!found) {
      continue;
    }
    const { scenario, rule } = found;
    let parent = rule ? suiteOf(root, rule) : root;
    const isExample = exampleId !== undefined;
    if (isExample) {
      parent = suiteOf(parent, scenario);
    }
    const { line, column = 1 } = pickle.location ?? scenario.location;
    const keyword = isExample
      ? exampleName(feature?.language ?? "en")
      : scenario.keyword;
    parent.children.push({
      name: pickle.name || keyword,
      keyword,
      line,
      column,
      // Its pickle's, combined (`./gherkinTags.ts`).
      tags: pickle.tags.map(({ name }) => name),
    });
  }
  return root;
};
