// A feature file's plan checked: its test module can be made of it (`./featureModule.ts`, an
// extension's). Its error otherwise, the plugin's: a file that doesn't parse (a list, every parse
// error a member at its place), or has a tag that can't be read (`./gherkinTags.ts`, at the tag).
// The plans give it (`./plans.ts`' `checkedPlanOf`). Main only.
import type { ParseError } from "@cucumber/messages";
import type { FeatureGherkin } from "../../types/feature.ts";
import { placeError, pluginError, pluginErrors } from "../../utils/errors.ts";
import { tagError } from "./gherkinTags.ts";
import type { Plan } from "./plan.ts";

/** A feature file's plan that a test module can be made of: it parsed, its tags can be read. */
export type CheckedPlan = Plan & { gherkin: FeatureGherkin };

/**
 * A parse error of feature file `file` as a member of its list: Gherkin's message without its
 * `(line:column): ` (when it's the error's own place), at its place (none without one).
 */
const parseErrorOf = (file: string, { message, source }: ParseError) => {
  const { line, column } = source.location ?? {};
  if (line === undefined) {
    return placeError({ what: message, stack: "" });
  }
  const own = `(${column === undefined ? `${line}` : `${line}:${column}`}): `;
  return placeError({
    what: message.startsWith(own) ? message.slice(own.length) : message,
    position: { file, line, column: column ?? 1 },
  });
};

/**
 * `plan` (feature file `file`'s, `uri` from the root), if its test module can be made: thrown, the
 * plugin's error, if the file doesn't parse (a list, every parse error at its place) or has a tag
 * that can't be read (at the tag).
 */
export const checkedPlan = (
  uri: string,
  file: string,
  plan: Plan,
): CheckedPlan => {
  if (plan.parseErrors.length > 0 || !plan.gherkin) {
    throw pluginErrors(
      `${uri} can't be parsed`,
      plan.parseErrors.map((error) => parseErrorOf(file, error)),
    );
  }
  // A tag that can't be read (`./gherkinTags.ts`): the file's error, at the tag (its code frame too).
  const badTag = tagError(plan.gherkin.document);
  if (badTag) {
    throw pluginError(badTag.message, {
      position: { file, line: badTag.line, column: badTag.column },
    });
  }
  return { ...plan, gherkin: plan.gherkin };
};
