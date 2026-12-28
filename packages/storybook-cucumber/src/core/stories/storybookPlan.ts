// Storybook: a planned feature file made for Storybook (`./storybookPlans.ts`'s
// `storybookPlanOf`): linked to its stories file (`./linkedFeature.ts`, by the support files'
// Storybook steps) and its stories module written (`./featureStories.ts`), or, its links failing,
// what stops it (the plugin's error, every one listed). A hook writes the module its plan gives
// (`./featureStoriesModule.ts`). Main only.
import type {
  FeatureSuite,
  FeatureTest,
} from "@lotun/vitest-cucumber/internal/core";
import { sanitize } from "../storybook.ts";
import { type Located, locatedErrors } from "../utils/errors.ts";
import type { FeatureLinks } from "./featureLinks.ts";
import type { FailedPlan, FeaturePlan } from "./featurePlan.ts";
import { featureStoriesOf } from "./featureStories.ts";
import { linkedFeatureOf, type SameLabel } from "./linkedFeature.ts";
import type { StoriesOf } from "./storiesFile.ts";
import type { TitleOf } from "./storiesTitle.ts";
import type { PlannedStory, StorybookPlan } from "./storybookPlans.ts";
import { storyTagsOf, testTagsOf } from "./storybookTags.ts";
import { sameIdErrorsOf, storyIdOf } from "./storyIds.ts";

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
 * stories (`storiesOf`), its title its stories file's (as Storybook titles it: `titleOf`),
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
  titleOf,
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
  titleOf: TitleOf;
  /** The tags the project's preview gives every story (`./previewTags.ts`): none where unknown. */
  previewTags?: readonly string[];
}): Promise<StorybookPlan | FailedPlan> => {
  const { gherkin, tree } = plan;
  const { places } = links;
  const linked = await linkedFeatureOf({
    featureLine: gherkin.document.feature?.location.line ?? 1,
    places,
    root,
    linked: links,
    stepErrors,
    label,
    sameLabel,
    storiesOf,
    titleOf,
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
    pickles: gherkin.pickles,
    tree,
    storiesFile: linked.storiesFile,
    storiesTitle: linked.title,
    stories: linked.stories,
    links: linked.links,
    label,
  });
  // Two of its stories with one id: stopped, each named (its module isn't used).
  const sameIds = sameIdErrorsOf({
    places,
    document: gherkin.document,
    title,
    stories: scenarios,
  });
  if (sameIds.length > 0) {
    return {
      error: locatedErrors(
        "feature file has scenarios with the same story id",
        sameIds,
      ),
    };
  }
  // Each story's tags, as Storybook combines them (the preview's, its stories file's meta's, its
  // story's own and its scenario's): its test's are these but Storybook's own (`./storybookTags.ts`).
  const stories = new Map<number, PlannedStory>(
    scenarios.map(({ line, export: exportName, unmounted, storyTags }) => [
      line,
      {
        exportName,
        id: storyIdOf(title, exportName),
        unmounted,
        tags: storyTagsOf([
          ...previewTags,
          ...linked.stories.metaTags,
          ...storyTags,
        ]),
      },
    ]),
  );
  return {
    ...plan,
    tree: withTestTags(tree, (test) =>
      testTagsOf(stories.get(test.line)?.tags ?? test.tags),
    ),
    stories: {
      code,
      title,
      titles,
      // As Storybook's preview makes a meta's id (`normalizeComponentAnnotations`).
      storiesFileId: sanitize(linked.stories.id ?? linked.title),
      byLine: stories,
    },
  };
};
