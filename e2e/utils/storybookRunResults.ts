// A Vite plugin the e2e harness gives the Vitest Storybook starts for a run from its UI (a case's
// `run`, the `storybook-ui-dev` mode: the project's `vitest.config.ts`, which the harness writes,
// `../features/support/harness.ts`): what that run's tests did, written to `resultsFile` in the
// project's folder as the run ends, before Storybook says it's done (Vitest awaits its reporters,
// Storybook Vitest), so the harness reads it then (`../features/support/storybookRun.ts`). Storybook
// itself tells the results of the stories asked for alone: a test more than those shows here. Repo
// only: Storybook's child process (the config loads it).
import { writeFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vitest/config";
import type { FileResult, TestResult } from "../types/results.ts";
import { resultsOf } from "./testResults.ts";

/** The file of a run's results, by path from the project's root. */
export const resultsFile = "run-results.json";

/** What `resultsFile` has: each test's and each file's result, by its name. */
export interface WrittenResults {
  tests: [name: string, result: TestResult][];
  files: [name: string, result: FileResult][];
}

/** The plugin writing each run's results into the project's folder `root`. */
export const runResults = (root: string): Plugin => ({
  name: "e2e-storybook-run-results",
  configureVitest: ({ vitest }) => {
    vitest.config.reporters.push({
      onTestRunEnd: (modules) => {
        const { tests, files } = resultsOf(modules);
        const results: WrittenResults = {
          tests: [...tests],
          files: [...files],
        };
        writeFileSync(path.join(root, resultsFile), JSON.stringify(results));
      },
    });
  },
});
