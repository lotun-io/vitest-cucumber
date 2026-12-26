import { meta } from "../../utils/cases.ts";
import { buttonStories, project } from "../storybook/_meta.ts";

export default meta({
  description:
    "`storybook dev` follows the project as it's saved: a feature, its stories file, the support code\n(its Storybook steps, its list, a module it imports), each change shown in its stories and its\nindex without a restart (a feature file Storybook doesn't list none of its); and an open page: its\nstory played once as its feature is saved, not again as a save leaves its stories module as it\nwas, and Storybook setting its annotations up again in place (the AfterAll hooks, then the\nBeforeAll hooks again).",
  modes: ["storybook-ui-dev"],
});

// Its cases' project: the `storybook` topic's (its support code, Storybook steps, button and stories).
export { buttonStories, project };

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

/** The id of `buttonFeature`'s story: the one a case keeps open (`expect.openStory`). */
export const pressedStory = "button-feature-button--pressed";

/** The project's support (`project`'s), with the BeforeAll and AfterAll hooks too. */
export const supportWithHooks = `
import { storybook } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

// Each scenario's World: its story, Storybook's own context.
export const { Given, When, Then, Before, BeforeAll, AfterAll } = defineSupport((sb) =>
  sb.extend({ storybook }).world(({ extensions }) => ({
    story: extensions.storybook.story<StoryContext>(),
  })),
);
`;

/** The module the preview config of `hooksProject` imports: its stories' `layout`. */
export const layoutModule = (layout: string) => `
export const layout = ${JSON.stringify(layout)};
`;

/**
 * A project whose preview config imports a module of the project (`src/layout.ts`, a story's
 * `layout`), its support code with `hooks` (a file of BeforeAll and AfterAll hooks): saving the
 * module, Storybook sets an open page's annotations up again in place, the addon's `beforeAll`
 * among them, its cleanup first (the AfterAll hooks).
 */
export const hooksProject = (hooks: string) =>
  project({
    ".storybook/preview.ts": `
import { layout } from "../src/layout.ts";

export default { parameters: { layout } };
`,
    "src/layout.ts": layoutModule("padded"),
    "features/support/api.ts": supportWithHooks,
    "features/steps/hooks.ts": hooks,
    "features/button.feature": buttonFeature(),
  });
