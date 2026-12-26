// A case's checks (`expect`, as Vitest's, the e2e cases' only import from here): each check a kind
// of its own (its function, the step the generator writes for it, the step's definition; a new kind
// a file here, its steps defined in `defineVitestChecks` or `defineStorybookChecks`), and the groups that say where they run, one of
// them around every check of a case:
//
//   expect: [
//     expect.vitest(expect.tests({ … }), expect.written("log.txt", `…`)),
//     expect.storybook.ui(expect.stories({ … })),
//     expect.storybook.ui.build(expect.buildFailed("…")),
//     expect.all(expect.written("log.txt", `…`)),
//   ]
//
// `expect.vitest`: every mode Vitest runs (node mode, browser mode, story tests);
// `expect.storybook.ui` Storybook's own UI, all its modes: `.ui.build` `storybook build`'s alone,
// `.ui.dev` `storybook dev`'s alone. A group takes only the checks of what its modes have (`Check`'s `reads`): Vitest's
// results and output, Storybook's stories, a failed build's output, a dev server's failed index; a
// project's file (`written`) and a skip (`skipped`) in any. `expect.all`: every mode, for what any
// host leaves (a file the run wrote), so a case writes it once.
import type { Check, Group, Mode, Reads } from "../../types/cases.ts";
import type { StorybookSupport, VitestSupport } from "../../types/worlds.ts";
import { modes as everyMode, storybookUIModes, vitestModes } from "../cases.ts";
import { buildFailed, defineBuildFailed } from "./buildFailed.ts";
import { coverage, defineCoverage } from "./coverage.ts";
import { defineDocs, docs } from "./docs.ts";
import { defineFileError, fileError } from "./fileError.ts";
import { defineIndexFailed, indexFailed } from "./indexFailed.ts";
import { defineListed, listed } from "./listed.ts";
import { defineOpenStory, openStory } from "./openStory.ts";
import { defineOutput, output, outputWithout } from "./output.ts";
import { skipped } from "./skipped.ts";
import { defineStarted, startError } from "./started.ts";
import { defineStories, stories } from "./stories.ts";
import { defineStoryConsole, storyConsole } from "./storyConsole.ts";
import { defineStoryResults, storyResults } from "./storyResults.ts";
import { defineTestError, testError, testErrors } from "./testError.ts";
import { defineTests, tests } from "./tests.ts";
import { defineWritten, written } from "./written.ts";

export type { ListedExpected } from "./listed.ts";
export type { StoryExpected } from "./stories.ts";
export type { TestExpected } from "./tests.ts";

/** A group of `modes`, taking the checks that read `R`. */
const group =
  <R extends Reads>(modes: readonly Mode[]) =>
  (...checks: Check<R>[]): Group => ({ modes, checks });

/** A case's checks, and the groups each goes in (`Case`'s `expect`). */
export const expect = {
  tests,
  testError,
  testErrors,
  fileError,
  output,
  outputWithout,
  listed,
  startError,
  coverage,
  stories,
  storyConsole,
  storyResults,
  openStory,
  docs,
  buildFailed,
  indexFailed,
  written,
  skipped,
  /** Every mode: what any host leaves (a project's file). */
  all: group<"any">(everyMode),
  /** Every mode Vitest runs: node mode, browser mode, story tests. */
  vitest: group<"vitest" | "any">(vitestModes),
  storybook: {
    /** Every mode of Storybook's own UI (`storybook build`, `storybook dev`), or one of them alone. */
    ui: Object.assign(group<"storybook" | "any">(storybookUIModes), {
      /** `storybook build` alone (its places the built assets', a failed build). */
      build: group<"storybook" | "build" | "any">(["storybook-ui-build"]),
      /** `storybook dev` alone (its places the served modules', a failed index). */
      dev: group<"storybook" | "index" | "any">(["storybook-ui-dev"]),
      /** A run started from Storybook's UI (a case's `run`, in `storybook dev`): its tests, its results there. */
      run: group<"vitest" | "run" | "any">(["storybook-ui-dev"]),
    }),
  },
};

/** The steps of the checks of Vitest's runs (`../../features/support/extensions/vitest.ts`). */
export const defineVitestChecks = (api: VitestSupport) => {
  defineTests(api);
  defineTestError(api);
  defineFileError(api);
  defineListed(api);
  defineOutput(api);
  defineStarted(api);
  defineCoverage(api);
};

/** Those of Storybook's UI, and of a file either host wrote (`../../features/support/extensions/storybook.ts`). */
export const defineStorybookChecks = (api: StorybookSupport) => {
  defineWritten(api);
  defineStories(api);
  defineStoryConsole(api);
  defineStoryResults(api);
  defineOpenStory(api);
  defineDocs(api);
  defineBuildFailed(api);
  defineIndexFailed(api);
};
