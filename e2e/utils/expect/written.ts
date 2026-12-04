// The check of a file the run wrote (a log the project's hooks append to, …): its whole text
// (`Then the file "…" is:`, a doc string; its last newline the step's, as the files' are).
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  checkFailed,
  type E2ESupport,
  runOf,
} from "../../features/support/world.ts";
import type { Check } from "../cases.ts";
import { docString, quoted } from "../gherkin.ts";

/** The file `file` (from the project's root) the run wrote is `text`. */
export const written = (file: string, text: string): Check => ({
  step: [
    `the file ${quoted(file)} is:`,
    ...docString(text.replace(/^\n+/, "")),
  ],
});

export const defineWritten = ({ Then }: E2ESupport) => {
  Then("the file {string} is:", async (world, file, { docString: text }) => {
    const run = runOf(world);
    const expected = `${text ?? ""}\n`;
    const actual = await readFile(path.join(run.dir, file), "utf8").catch(
      () => undefined,
    );
    if (actual !== expected) {
      throw checkFailed(
        `the file "${file}" is ${actual === undefined ? "missing" : `:\n${actual}`}\nexpected:\n${expected}`,
        run,
      );
    }
  });
};
