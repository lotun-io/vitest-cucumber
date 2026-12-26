import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Stories run from Storybook's UI (its sidebar's run buttons), in the Vitest Storybook starts itself:\na scenario asked for runs its own test, no other, and Storybook shows its result.",
  modes: ["storybook-ui-dev"],
});

// Its cases' project: the `storybook` topic's (its support code, Storybook steps, button and stories).
export { project } from "../storybook/_meta.ts";

/** A scenario `name` on the button's story `story`, its button saying `label`, in `indent`. */
const scenario = (name: string, story: string, label = story, indent = "  ") =>
  [
    `${indent}Scenario: ${name}`,
    `${indent}  Given the "${story}" story`,
    `${indent}  Then the button says "${label}"`,
  ].join("\n");

/**
 * A feature `name` on the button's stories: one name twice, one of them in a rule (`again`: that
 * one's name, and what its button is expected to say), and a name with a `/`.
 */
export const payFeature = (
  name = "Pay",
  again = "By card",
  label = "Secondary",
) => `
Feature: ${name}

  Background:
    Given the stories of "src/Button.stories.ts"

${scenario("By card", "Primary")}

${scenario("Cash/card", "Primary")}

  Rule: Abroad

${scenario(again, "Secondary", label, "    ")}
`;

const given = '✓ Given the stories of "src/Button.stories.ts"';

/** A story of `payFeature`'s as `expect.stories` reads it in the preview, before any run. */
const shown = (story: string) => ({
  status: "passed" as const,
  steps: [
    given,
    `✓ Given the "${story}" story`,
    `✓ Then the button says "${story}"`,
  ],
});

/** `payFeature()`'s stories in the preview: their ids are the ones a run names. */
export const payStories = {
  "button-feature-pay--by-card": shown("Primary"),
  "button-feature-pay--cash-card": shown("Primary"),
  "button-feature-pay--abroad-by-card": shown("Secondary"),
};
