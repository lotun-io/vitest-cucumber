// The check of a Vitest that didn't start (a wrong option: the plugin throws as it's made): its
// error's message, whole (`Then Vitest fails to start with:`, a doc string).
import type { Check } from "../../types/cases.ts";
import type { VitestSupport } from "../../types/worlds.ts";
import { docString } from "../gherkin.ts";

/** Vitest didn't start, its error `error`. */
export const startError = (error: string): Check<"vitest"> => ({
  reads: "vitest",
  step: ["Vitest fails to start with:", ...docString(error)],
});

export const defineStarted = ({ Then }: VitestSupport) => {
  Then(
    "Vitest fails to start with:",
    ({ world: { startError: actual }, docString }) => {
      const expected = docString?.content ?? "";
      if (actual === undefined) {
        throw new Error(
          `Vitest started; expected it to fail with:\n${expected}`,
        );
      }
      if (actual !== expected) {
        throw new Error(
          `Vitest failed to start with:\n${actual}\n\nnot:\n${expected}`,
        );
      }
    },
  );
};
