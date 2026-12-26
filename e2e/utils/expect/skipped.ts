// A skip (`expect.skipped(reason)`): a mode whose host doesn't have what the case is about (Vitest's
// config or timeout in Storybook's UI, …). The case says so, with its reason, instead of a check
// (the generator refuses a case that says nothing for a mode of its): the mode's feature file has
// no scenario of it (`../generate.ts`), so it has no step.
import type { Check } from "../../types/cases.ts";

/** This mode doesn't check the case, for `reason`. */
export const skipped = (reason: string): Check<"any"> => ({
  reads: "any",
  skipped: reason,
  step: [],
});
