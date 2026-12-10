// Storybook: a planned feature file made for Storybook (`./storybookPlans.ts`'s
// `storybookPlanOf`): linked to its stories file (`./linkedFeature.ts`, by the support files'
// Storybook steps) and its stories module written (`./featureStories.ts`), or, its links failing,
// what stops it (the plugin's error, every one listed). A hook writes the module its plan gives
// (`./featureStoriesModule.ts`).
import type {
  FeatureSuite,
  FeatureTest,
} from "@lotun/vitest-cucumber/internal/core";
import { sanitize, storyNameFromExport, toId } from "storybook/internal/csf";
import { type Located, locatedErrors } from "../utils/errors.ts";
import type { FeatureLinks } from "./featureLinks.ts";
import { featurePlacesOf } from "./featurePlaces.ts";
import type { FailedPlan, FeaturePlan } from "./featurePlan.ts";
import { featureModuleOf } from "./featureRuntimeModule.ts";
import { featureStoriesOf } from "./featureStories.ts";
import { linkedFeatureOf, type SameLabel } from "./linkedFeature.ts";
import type { StoriesOf } from "./storiesFile.ts";
import type { AutoTitleOf } from "./storiesTitle.ts";
import type { StorybookPlan } from "./storybookPlans.ts";
import { storybookTags, testTagsOf } from "./storybookTags.ts";
import { sameIdErrorsOf } from "./storyIds.ts";

/** `tree` with each test's tags the ones `tagsOf` gives it. */
const withTestTags = (
  tree: FeatureSuite,
  tagsOf: (test: FeatureTest) => string[],
): FeatureSuite => ({
  ...tree,
  children: tree.children.map((child) =>
    "children" in child
      ? withTestTags(child, tagsOf)
      : { ...child, tags: tagsOf(child) },
  ),
});

/**
 * Feature file `feature` (its `plan`; its links `linked`, with the Storybook steps' own
 * errors `stepErrors`) for the project at `root`: its links checked against its stories file's
 * stories (`storiesOf`), its title its stories file's (Storybook's automatic one: `autoTitleOf`),
 * its stories module written. One that can't be linked (`./linkedFeature.ts`: no stories file,
 * its `label`'s id another feature's on it, `sameLabel`, …) is stopped by its links' errors; one
 * whose stories have one id between two of them (`./storyIds.ts`), by those. Its tests' tags are
 * their stories' (`previewTags` first: `./storybookTags.ts`).
 */
export const storybookPlanFrom = async ({
  feature,
  plan,
  linked: links,
  label,
  sameLabel,
  stepErrors,
  root,
  storiesOf,
  autoTitleOf,
  previewTags = [],
}: {
  feature: string;
  plan: FeaturePlan;
  linked: FeatureLinks;
  /** Its label (`Feature: <name>`). */
  label: string;
  /** The other feature files on its stories file whose labels give its id (by path). */
  sameLabel: readonly SameLabel[];
  stepErrors: readonly Located[];
  root: string;
  /** A stories file's stories, as Storybook reads them (kept: `./storybookPlans.ts`). */
  storiesOf: (file: string) => Promise<StoriesOf>;
  /** Storybook's automatic title of a stories file (`./storiesTitle.ts`). */
  autoTitleOf: AutoTitleOf;
  /** The tags the project's preview gives every story (`./previewTags.ts`): none where unknown. */
  previewTags?: readonly string[];
}): Promise<StorybookPlan | FailedPlan> => {
  const { gherkin, tree } = plan;
  const places = featurePlacesOf(feature, gherkin.document);
  // Storybook's built-in tags (`Tag`).
  const tag = storybookTags;
  const linked = await linkedFeatureOf({
    featureLine: gherkin.document.feature?.location.line ?? 1,
    places,
    root,
    linked: links,
    stepErrors,
    label,
    sameLabel,
    storiesOf,
    autoTitleOf,
    idOf: sanitize,
  });
  if ("errors" in linked) {
    // Each error once (a Background's step reaches every scenario: its error would be each
    // one's: `locatedErrors`), in the order they came.
    return {
      error: locatedErrors(
        "feature file can't be linked to stories",
        linked.errors,
      ),
    };
  }
  const { code, title, titles, scenarios } = featureStoriesOf({
    feature,
    document: gherkin.document,
    pickles: gherkin.pickles,
    tree,
    storiesFile: linked.storiesFile,
    storiesTitle: linked.title,
    stories: linked.stories,
    links: linked.links,
    featureModule: featureModuleOf(feature),
    idOf: sanitize,
    tag,
  });
  // Two of its stories with one id: stopped, each named (its module isn't used).
  const sameIds = sameIdErrorsOf({
    places,
    document: gherkin.document,
    metaId: sanitize(title),
    stories: scenarios,
    ids: { toId, storyNameFromExport },
  });
  if (sameIds.length > 0) {
    return {
      error: locatedErrors(
        "feature file has scenarios with the same story id",
        sameIds,
      ),
    };
  }
  // Each test's Vitest tags: its story's, as Storybook combines them (the preview's, its stories
  // file's meta's, its story's own and its scenario's), but Storybook's own (`./storybookTags.ts`).
  const storyTags = new Map(
    scenarios.map(({ line, storyTags: tags }) => [
      line,
      testTagsOf([...previewTags, ...linked.stories.metaTags, ...tags], tag),
    ]),
  );
  return {
    ...plan,
    tree: withTestTags(
      tree,
      (test) => storyTags.get(test.line) ?? testTagsOf(test.tags, tag),
    ),
    stories: { code, title, titles },
  };
};
