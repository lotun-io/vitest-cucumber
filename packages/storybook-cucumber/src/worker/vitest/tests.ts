// A feature file's story tests, as its stories module declares them
// (`../../core/stories/featureStoriesModule.ts` writes the calls): a suite's `describe`, a scenario's
// `storyTest`, whose test runs the scenario's story (`./storyTest.ts`). The feature's runtime is the
// plugin's (browser mode's host: the support code, BeforeAll and AfterAll by the file's `beforeAll`),
// each test one of its (`hostTest`): cancelled with its test, waited for, its hooks' errors shown.
//
// The tests are on Vitest's `test`, not the plugin's worker fixture's: the addon's setup file has
// an `afterEach((ctx) => …)`, which Vitest rejects for a test using fixtures. Never concurrent: the
// support code's module state is shared by every scenario the page runs. Vitest's hosts only.
import {
  browserHost,
  type Feature,
  featureRuntime,
} from "@lotun/vitest-cucumber/internal/worker";
import { describe, test } from "vitest";
import { metaOf, storyOf } from "../feature.ts";
import {
  runStoryTest,
  type ScenarioStory,
  type TestStory,
} from "./storyTest.ts";

/** Browser mode's feature runtime (the Storybook steps' placeholders: the support code's own). */
const runtimeOf = featureRuntime(browserHost);

/**
 * `feature`'s story tests: its stories' helpers (`storyOf`, `metaOf`), and the calls its module
 * declares them with. `testStory` is the addon's, imported by the module: it resolves from the project.
 */
export const storyTests = ({
  testStory,
  ...source
}: {
  testStory: TestStory;
  feature: Feature;
  importSupport: Parameters<typeof runtimeOf>[0]["importSupport"];
}) => {
  const { hostTest } = runtimeOf(source);
  return {
    // The stories' own plays are the preview's: a test gives its story its own.
    feature: { storyOf, metaOf, play: () => undefined },
    describe: (name: string, body: () => void) => {
      describe(name, body);
    },
    /** A scenario's test, with its story's tags; `skip`: left out by Storybook's tag filter. */
    storyTest: (
      name: string,
      { tags, skip }: { tags: string[]; skip: boolean },
      scenario: ScenarioStory,
    ) => {
      test(name, { tags, skip, concurrent: false, timeout: 0 }, (context) =>
        hostTest(context, (host) =>
          runStoryTest(testStory, scenario, context, host),
        ),
      );
    },
  };
};
