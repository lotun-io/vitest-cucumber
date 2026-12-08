// A skip (`expect.skipped(reason)`): a mode whose host doesn't have what the case is about (Vitest's
// config or timeout in Storybook's UI, …). Its mode's scenario is its step alone (nothing written,
// nothing run): `Then it isn't checked in this mode: <reason>`, a skipped step, so the run reports
// the scenario skipped, its reason in the feature file.
import type { E2ESupport } from "../../features/support/world.ts";
import type { Check } from "../cases.ts";

/** This mode doesn't check the case, for `reason`. */
export const skipped = (reason: string): Check<"any"> => ({
  reads: "any",
  skipped: reason,
  step: [`it isn't checked in this mode: ${reason}`],
});

export const defineSkipped = ({ Then }: E2ESupport) => {
  Then("it isn't checked in this mode: {}", () => "skipped" as const);
};
