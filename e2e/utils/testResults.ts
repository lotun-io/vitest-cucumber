// A Vitest run's results as the e2e checks read them (`./expect/`): each test's by its full name,
// each file's by its path. Read off Vitest's own modules: the harness' nested Vitest's
// (`../features/support/harness.ts`, `../features/support/watch.ts`), and the Vitest Storybook
// starts for a run from its UI, in that process (`./storybookRunResults.ts`). Plain data (JSON).
import { stripVTControlCharacters } from "node:util";
import type { TestModule } from "vitest/node";
import { slash } from "../../packages/vitest-cucumber/src/utils/slash.ts";
import type { FileResult, TestResult } from "../types/results.ts";

/**
 * `text` without the link Storybook's addon writes before a failed story test's message (its setup
 * file's `afterEach`: "Click to debug the error directly in Storybook: <url>", then an empty
 * line), so it reads as a feature file's test's in every mode.
 */
export const withoutDebugLinks = (text: string) =>
  text.replaceAll(
    /\nClick to debug the error directly in Storybook: [^\n]*\n\n/g,
    "",
  );

/** An error's message, without colors (nor a story test's debug link). */
const messageOf = ({ message }: { message: string }) =>
  withoutDebugLinks(stripVTControlCharacters(message));

/** The results of `modules` (this run's): each test's by its full name, each file's by its path. */
export const resultsOf = (modules: readonly TestModule[]) => {
  const tests = new Map<string, TestResult>();
  const files = new Map<string, FileResult>();
  for (const module of modules) {
    files.set(slash(module.relativeModuleId), {
      state: module.state(),
      errors: module.errors().map(messageOf),
    });
    for (const test of module.children.allTests()) {
      const result = test.result();
      tests.set(test.fullName, {
        state: result.state,
        errors: (result.errors ?? []).map(messageOf),
        line: test.location?.line,
        tags: test.tags,
        note: result.state === "skipped" ? result.note : undefined,
      });
    }
  }
  return { tests, files };
};
