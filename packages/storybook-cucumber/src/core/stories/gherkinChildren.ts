// A feature's Backgrounds, scenarios and rules as one list, for what reads all of them: their lines
// (`./storyIds.ts`, `./featureLinks.ts`, `./featurePlaces.ts`), their highlights
// (`./gherkinTokens.ts`). Main only.
import type {
  FeatureChild,
  GherkinDocument,
} from "@lotun/vitest-cucumber/@cucumber/messages";

/** The children of `document`'s feature in the order they're written, a rule's own after the rule. */
export const gherkinChildren = ({ feature }: GherkinDocument): FeatureChild[] =>
  (feature?.children ?? []).flatMap((child) => [
    child,
    ...(child.rule?.children ?? []),
  ]);
