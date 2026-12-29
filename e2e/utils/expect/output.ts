// The check of what the run printed (Vitest's reporters, the project's own output; no colors):
// a part of it (`Then the output has:`, a doc string), or a regular expression it matches (`Then
// the output matches:`, `/…/flags`); a part it hasn't (`Then the output doesn't have:`).
import type { Check } from "../../types/cases.ts";
import type { VitestSupport } from "../../types/worlds.ts";
import { docString, regexOf } from "../gherkin.ts";
import { checkFailed, runOf } from "../worlds.ts";

/** The run's output has `text` (or matches it). */
export const output = (text: string | RegExp): Check<"vitest"> => ({
  reads: "vitest",
  step:
    typeof text === "string"
      ? ["the output has:", ...docString(text)]
      : ["the output matches:", ...docString(String(text))],
});

/** The run's output hasn't `text`. */
export const outputWithout = (text: string): Check<"vitest"> => ({
  reads: "vitest",
  step: ["the output doesn't have:", ...docString(text)],
});

export const defineOutput = ({ Then }: VitestSupport) => {
  Then("the output has:", ({ world, step }) => {
    const run = runOf(world);
    if (!run.output.includes(step.docString?.content ?? "")) {
      throw checkFailed(
        `the output doesn't have:\n${step.docString?.content ?? ""}`,
        run,
      );
    }
  });
  Then("the output doesn't have:", ({ world, step }) => {
    const run = runOf(world);
    if (run.output.includes(step.docString?.content ?? "")) {
      throw checkFailed(
        `the output has:\n${step.docString?.content ?? ""}`,
        run,
      );
    }
  });
  Then("the output matches:", ({ world, step }) => {
    const run = runOf(world);
    const regex = regexOf(step.docString?.content ?? "");
    if (!regex.test(run.output)) {
      throw checkFailed(`the output doesn't match ${String(regex)}`, run);
    }
  });
};
