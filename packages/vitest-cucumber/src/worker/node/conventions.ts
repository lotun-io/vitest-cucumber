// Node mode's change of the plugin's conventions (`../platform/conventions.ts`): with
// `cucumberCompatibility("@cucumber/cucumber")`, cucumber's steps' data tables the installed
// cucumber's `DataTable` (the plugin's optional peer), cucumber's convention's `stepData` set by
// `./cucumberMethods.ts` as it loads it (nothing here loads cucumber: without compatibility, no
// change). One per worker (its module one instance, as `./scope.ts`), applied by node mode's host
// as each runtime is made, after the support code loaded (`./host.ts`). Node mode only.
import type { ConventionRules } from "@lotun/cucumber-runtime";
import type { PluginConventions } from "../platform/conventions.ts";

/** Cucumber's steps' `stepData`, once `./cucumberMethods.ts` loaded cucumber. */
export const nodeCucumber: { stepData?: ConventionRules["stepData"] } = {};

/** `conventions` with node mode's change: cucumber's convention's `stepData`, once set. */
export const nodeConventions = (
  conventions: PluginConventions,
): PluginConventions => {
  const { stepData } = nodeCucumber;
  return stepData
    ? {
        ...conventions,
        "@cucumber/cucumber": {
          ...conventions["@cucumber/cucumber"],
          stepData,
        },
      }
    : conventions;
};
