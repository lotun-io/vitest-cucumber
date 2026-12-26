// The check of a file the run wrote (a log the project's hooks append to, …): its whole text
// (`Then the file "…" is:`, a doc string; its last newline the step's, as the files' are). Any
// host's: Vitest's run's folder, or the built Storybook's (its page's log saved there as
// `log.txt` once its stories are read: `../../features/support/storybookPreview.ts`).
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Check } from "../../types/cases.ts";
import type { StorybookSupport } from "../../types/worlds.ts";
import { docString, fileTextOf, quoted } from "../gherkin.ts";
import { checkFailed, previewOf, runOf } from "../worlds.ts";

/** The file `file` (from the project's root) the run wrote is `text`. */
export const written = (file: string, text: string): Check<"any"> => ({
  reads: "any",
  step: [
    `the file ${quoted(file)} is:`,
    ...docString(text.replace(/^\n+/, "")),
  ],
});

export const defineWritten = ({ Then }: StorybookSupport) => {
  Then("the file {string} is:", async ({ world, docString }, file) => {
    // A Vitest run's (or its start's error), else the built Storybook's.
    const run =
      world.vitest.run !== undefined || world.vitest.startError !== undefined
        ? runOf(world.vitest)
        : undefined;
    const dir = run?.dir ?? previewOf(world).dir;
    const expected = fileTextOf(docString?.content);
    const actual = await readFile(path.join(dir, file), "utf8").catch(
      () => undefined,
    );
    if (actual !== expected) {
      const message = `the file "${file}" is ${actual === undefined ? "missing" : `:\n${actual}`}\nexpected:\n${expected}`;
      throw run ? checkFailed(message, run) : new Error(message);
    }
  });
};
