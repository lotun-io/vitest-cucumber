// A scenario run from Storybook's UI (its sidebar, a story's test button). Storybook's Vitest addon
// runs the stories asked for by a name filter it makes of each story's name (`^It says save$`), in a
// Vitest of its own (its child process). Vitest matches a test's full name, its suites' names among
// it, and a feature's tests are in suites (`Cart > Nested > It says save`), so that filter runs
// none of them. The addon has no way in, so two methods of its manager (`VitestManager`, private;
// reached by its reporter, which has its `testManager`) are wrapped, each calling Storybook's own:
// - `buildStoryTestNamePattern` (a story's filter; it can't wait) is given a scenario's story with
//   its test's full name in place of its own, found by the story's id. Storybook still escapes it
//   and makes the filter. Any other story is given as it is.
// - `runTests` (a run asked for) first makes those names, from the features' plans as the files are
//   now: Storybook takes Vitest's file listeners away, so nothing else says a plan's parts changed.
// What's called is always the class' own method, never what the manager has: Storybook keeps its
// manager as it restarts Vitest (its config saved), and the plugin then made wraps it again, in
// place of the last one's wrapper. Run from elsewhere (the command line) there's no manager, and
// nothing is wrapped; a Storybook whose manager has no such methods has a warning instead.
// Storybook's story tests only (`./storyTests.ts`). Main only.
import {
  type FeaturePlans,
  isFeatureFile,
} from "@lotun/vitest-cucumber/internal/core";
import type { TestProject, Vitest } from "vitest/node";
import { packageName } from "../../utils/names.ts";
import { placesOf } from "../stories/placesOf.ts";
import type {
  createStorybookPlans,
  StorybookPlan,
} from "../stories/storybookPlans.ts";
import { storyIdOf } from "../stories/storyIds.ts";

/** What Vitest joins a test's suites' names and its own with, as it matches its name filter. */
const separator = " > ";

/** A story as Storybook's manager makes its filter: its index entry. */
interface IndexedStory {
  id: string;
  name: string;
}

/** Storybook's `VitestManager`, as this wraps it. */
interface StoryRunner {
  runTests: (payload: { storyIds?: string[] }) => Promise<void>;
  buildStoryTestNamePattern: (
    story: IndexedStory,
    ...rest: unknown[]
  ) => unknown;
}

/** The feature plans a run's names are made from. */
interface UiRunsPlans {
  plans: Pick<FeaturePlans, "cache">;
  storybookPlans: Pick<
    ReturnType<typeof createStorybookPlans>,
    "storybookPlanOf"
  >;
}

/** Each story of a feature's `plan`: its id, and its test's full name. */
const testNamesOf = ({ tree, gherkin, stories }: StorybookPlan) => {
  const places = placesOf(tree, gherkin.pickles);
  return [...stories.exports].flatMap(([line, exportName]) => {
    const place = places.get(line);
    if (!place) {
      return [];
    }
    // An unnamed feature has no suite.
    const names = [tree, ...place.suites, place.test]
      .map(({ name }) => name)
      .filter(Boolean);
    return [
      [storyIdOf(stories.title, exportName), names.join(separator)] as const,
    ];
  });
};

/** Storybook's manager among `vitest`'s reporters (none: Vitest wasn't started by Storybook's UI). */
const managerOf = (vitest: Vitest) =>
  (
    vitest.config.reporters as {
      testManager?: { vitestManager?: Partial<StoryRunner> };
    }[]
  ).find((reporter) => reporter.testManager)?.testManager?.vitestManager;

/**
 * Has a scenario run from Storybook's UI run its test: Storybook's manager in `vitest` wrapped, for
 * the feature files of `project`.
 */
export const runFromUi = (
  vitest: Vitest,
  project: TestProject,
  { plans, storybookPlans }: UiRunsPlans,
) => {
  const manager = managerOf(vitest);
  if (!manager && process.env.VITEST_CHILD_PROCESS !== "true") {
    return;
  }
  const { runTests, buildStoryTestNamePattern } = (
    manager ? Object.getPrototypeOf(manager) : {}
  ) as Partial<StoryRunner>;
  if (!manager || !runTests || !buildStoryTestNamePattern) {
    vitest.logger.warn(
      `[${packageName}] a scenario can't be run from Storybook's UI with this version of @storybook/addon-vitest, run every test there instead`,
    );
    return;
  }

  /** Each scenario's test's full name by its story's id, as the last run was asked for. */
  let testNames = new Map<string, string>();
  const readTestNames = async () => {
    plans.cache.clear();
    const { testFiles } = await project.globTestFiles();
    const made = await Promise.all(
      testFiles
        .filter((file) => isFeatureFile(file))
        .map((file) => storybookPlans.storybookPlanOf(file)),
    );
    // A broken feature has no scenario in the index: none is asked for.
    return new Map(
      made.flatMap((plan) => ("error" in plan ? [] : testNamesOf(plan))),
    );
  };

  manager.runTests = async (payload) => {
    // Without ids, every test of the files: no filter.
    if (payload.storyIds?.length) {
      testNames = await readTestNames();
    }
    return runTests.call(manager, payload);
  };
  manager.buildStoryTestNamePattern = (story, ...rest) =>
    buildStoryTestNamePattern.call(
      manager,
      { ...story, name: testNames.get(story.id) ?? story.name },
      ...rest,
    );
};
