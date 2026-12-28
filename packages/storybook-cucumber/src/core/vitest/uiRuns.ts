// A scenario run from Storybook's UI (its sidebar, a story's test button). Storybook's Vitest addon
// runs the stories asked for by a name filter it makes of each story's name (`^It says save$`), in a
// Vitest of its own (its child process). Vitest matches a test's full name, its suites' names among
// it, and a feature's tests are in suites (`Cart > Nested > It says save`), so that filter runs
// none of them. It's made again, of the tests' full names, as the run starts:
// - which stories are asked for: the addon has no way in, so the method of its manager that makes a
//   story's filter (`VitestManager`'s `buildStoryTestNamePattern`, private; the manager reached by
//   the addon's reporter, which has its `testManager`) is wrapped. It gives what Storybook's own
//   gives, and the story is kept until the run starts (at once: Storybook awaits nothing between).
// - their tests' full names: a reporter's `onTestRunStart`, which Vitest awaits before it reads its
//   filter, has the run's files, the asked for stories' alone: those features' plans have the
//   names, found by the stories' ids. The filter is Storybook's own of each name (it escapes it);
//   any other story's is as it was. A run that asked for no story (every test, a watched file's)
//   has no filter, and is left as it is.
// The plans are the files' as they are now: the plugin's own reporter, there before this one, clears
// their cache as a run starts (its `core/plugin/runStart.ts`). Storybook takes Vitest's file
// listeners away, so nothing else says a plan's parts changed.
// What's called is always the class' own method, never what the manager has: Storybook keeps its
// manager as it restarts Vitest (its config saved), and the plugin then made wraps it again, in
// place of the last one's wrapper. Run from elsewhere (the command line) there's no manager, and
// nothing is wrapped; a Storybook whose manager has no such method has a warning instead.
// Storybook's story tests only (`./storyTests.ts`). Main only.
import { isFeatureFile } from "@lotun/vitest-cucumber/internal/core";
import type { Vitest } from "vitest/node";
import { packageName } from "../../utils/names.ts";
import { placesOf } from "../stories/placesOf.ts";
import type {
  createStorybookPlans,
  StorybookPlan,
} from "../stories/storybookPlans.ts";

/** What Vitest joins a test's suites' names and its own with, as it matches its name filter. */
const separator = " > ";

/** A story as Storybook's manager makes its filter: its index entry. */
interface IndexedStory {
  id: string;
  name: string;
}

/** Storybook's `VitestManager`, as this wraps it. */
interface StoryRunner {
  buildStoryTestNamePattern: (
    story: IndexedStory,
    ...rest: unknown[]
  ) => string;
}

/** Each story of a feature's `plan`: its id, and its test's full name. */
const testNamesOf = ({ tree, gherkin, stories }: StorybookPlan) => {
  const places = placesOf(tree, gherkin.pickles);
  return [...stories.byLine].flatMap(([line, { id }]) => {
    const place = places.get(line);
    if (!place) {
      return [];
    }
    // An unnamed feature has no suite.
    const names = [tree, ...place.suites, place.test]
      .map(({ name }) => name)
      .filter(Boolean);
    return [[id, names.join(separator)] as const];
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
 * Has a scenario run from Storybook's UI run its test: the story asked for noted by Storybook's
 * manager in `vitest`, wrapped, and the run's filter made of the test's full name, from its
 * feature's plan (`storybookPlanOf`).
 */
export const runFromUi = (
  vitest: Vitest,
  {
    storybookPlanOf,
  }: Pick<ReturnType<typeof createStorybookPlans>, "storybookPlanOf">,
) => {
  const manager = managerOf(vitest);
  if (!manager && process.env.VITEST_CHILD_PROCESS !== "true") {
    return;
  }
  const { buildStoryTestNamePattern } = (
    manager ? Object.getPrototypeOf(manager) : {}
  ) as Partial<StoryRunner>;
  if (!manager || !buildStoryTestNamePattern) {
    vitest.logger.warn(
      `[${packageName}] a scenario can't be run from Storybook's UI with this version of @storybook/addon-vitest, run every test there instead`,
    );
    return;
  }

  /** The stories asked for since a run last started, by id: Storybook's filter of each, for a name. */
  let asked = new Map<string, (name?: string) => string>();
  manager.buildStoryTestNamePattern = (story, ...rest) => {
    const filterOf = (name = story.name) =>
      buildStoryTestNamePattern.call(manager, { ...story, name }, ...rest);
    asked.set(story.id, filterOf);
    return filterOf();
  };

  vitest.config.reporters.push({
    onTestRunStart: async (specifications) => {
      const stories = asked;
      asked = new Map();
      const features = new Set(
        specifications
          .map(({ moduleId }) => moduleId)
          .filter((file) => isFeatureFile(file)),
      );
      if (stories.size === 0 || features.size === 0) {
        return;
      }
      const made = await Promise.all(
        [...features].map((file) => storybookPlanOf(file)),
      );
      // A broken feature has no scenario in the index: none is asked for.
      const testNames = new Map(
        made.flatMap((plan) => ("error" in plan ? [] : testNamesOf(plan))),
      );
      const filters = [...stories].map(
        ([id, filterOf]) => `(?:${filterOf(testNames.get(id))})`,
      );
      vitest.setGlobalTestNamePattern(new RegExp(filters.join("|")));
    },
  });
};
