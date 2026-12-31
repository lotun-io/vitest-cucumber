// What a scenario's run looks up in its Gherkin document, read once for all the document's scenarios:
// every step by its id (the run query's lookups, `./runQuery.ts`), and the document with one scenario
// alone, for its plan (`makeTestPlan` reads all it's given, for each scenario). So a scenario costs the
// same in a file of ten and in one of thousands. A document is kept as long as its host keeps it; it
// never changes, the runtime freezes it (`../runner.ts`). Anywhere.
import type {
  FeatureChild,
  GherkinDocument,
  RuleChild,
  Step,
} from "@cucumber/messages";

export interface GherkinIndex {
  /** Its steps, by id: a scenario's, a background's or a rule's. */
  steps: ReadonlyMap<string, Step>;
  /** The document with scenario `id` alone: its rule, and the backgrounds before it. */
  only: (id: string | undefined) => GherkinDocument;
}

const backgroundsOf = <Child extends FeatureChild | RuleChild>(
  children: readonly Child[],
) => children.filter(({ background }) => background);

const indexOf = (document: GherkinDocument): GherkinIndex => {
  const { feature } = document;
  const steps = new Map<string, Step>();
  /** What's left of the feature for each scenario, by its id. */
  const childrenFor = new Map<string, FeatureChild[]>();
  const add = <Child extends FeatureChild | RuleChild>(
    siblings: readonly Child[],
    childrenWith: (left: Child[]) => FeatureChild[],
  ) => {
    const backgrounds = backgroundsOf(siblings);
    for (const child of siblings) {
      const { background, scenario } = child;
      for (const step of (background ?? scenario)?.steps ?? []) {
        steps.set(step.id, step);
      }
      if (scenario) {
        childrenFor.set(scenario.id, childrenWith([...backgrounds, child]));
      }
    }
  };
  const children = feature?.children ?? [];
  const backgrounds = backgroundsOf(children);
  add(children, (left) => left);
  for (const { rule } of children) {
    if (rule) {
      add(rule.children, (left) => [
        ...backgrounds,
        { rule: { ...rule, children: left } },
      ]);
    }
  }
  return {
    steps,
    only: (id = "") => {
      const left = childrenFor.get(id);
      return feature && left
        ? { ...document, feature: { ...feature, children: left } }
        : document;
    },
  };
};

/** Gives a document's index, made the first time it's asked for. */
export const createGherkinIndexes = () => {
  const indexes = new WeakMap<GherkinDocument, GherkinIndex>();
  return (document: GherkinDocument): GherkinIndex => {
    const index = indexes.get(document) ?? indexOf(document);
    indexes.set(document, index);
    return index;
  };
};
