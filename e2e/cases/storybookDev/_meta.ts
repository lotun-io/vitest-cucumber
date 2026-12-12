import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "`storybook dev` follows the project as it's saved: a feature, its stories file, the support code\n(its Storybook steps, its list, a module it imports), each change shown in its stories and its\nindex without a restart.",
  modes: ["storybook-ui-dev"],
});

// Its cases' project: the `storybook` topic's (its support code, Storybook steps, button and stories).
export { buttonStories, project } from "../storybook/_meta.ts";

/** A feature on the button's stories: a scenario on `story`, its button saying `label`. */
export const buttonFeature = (story = "Primary", label = story) => `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Pressed
    Given the "${story}" story
    Then the button says "${label}"
`;

/** The button feature's story, as `expect.stories` reads it, with `steps` after the Background's. */
export const pressed = (story: string, label = story) => ({
  status: "passed" as const,
  steps: [
    '✓ Given the stories of "src/Button.stories.ts"',
    `✓ Given the "${story}" story`,
    `✓ Then the button says "${label}"`,
  ],
});
