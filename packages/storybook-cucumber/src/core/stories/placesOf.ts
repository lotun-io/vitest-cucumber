// Each test of a feature's Vitest tree by its line (its pickle's), with its place in the tree: the
// names of the suites above it (its rule's, its outline's: the feature's left out), and whether it's
// an outline's example (its pickle made from an Examples row: two AST nodes). A story's title is
// its test's place (`./featureStories.ts`). Main only.
import type { Pickle } from "@lotun/vitest-cucumber/@cucumber/messages";
import type {
  FeatureSuite,
  FeatureTest,
} from "@lotun/vitest-cucumber/internal/core";

/** A test's place in its feature's tree. */
export interface TestPlace {
  test: FeatureTest;
  /** Whether it's an outline's example (its last suite the outline). */
  isExample: boolean;
  /** Its rule's and its outline's names, as they are. */
  suites: string[];
}

/** Each test of `tree` (made from `pickles`) by its line. */
export const placesOf = (
  tree: FeatureSuite,
  pickles: readonly Pickle[],
): Map<number, TestPlace> => {
  const examples = new Set(
    pickles.flatMap(({ location, astNodeIds }) =>
      location && astNodeIds.length > 1 ? [location.line] : [],
    ),
  );
  const places = new Map<number, TestPlace>();
  const walk = (parent: FeatureSuite, suites: string[]) => {
    for (const child of parent.children) {
      if ("children" in child) {
        walk(child, [...suites, child.name]);
      } else {
        places.set(child.line, {
          test: child,
          isExample: examples.has(child.line),
          suites,
        });
      }
    }
  };
  walk(tree, []);
  return places;
};
