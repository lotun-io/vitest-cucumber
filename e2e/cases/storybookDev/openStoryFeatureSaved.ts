import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, pressed, pressedStory, project } from "./_meta.ts";

/**
 * The button feature (`buttonFeature`) on `story`, `above` lines of comments above its scenario
 * (its line moves), and `more` steps after its own.
 */
const feature = (story: string, above: number, more: readonly string[]) =>
  buttonFeature(story).replace(
    "  Scenario: Pressed",
    [
      ...Array.from({ length: above }, () => "  # A line above the scenario"),
      "  Scenario: Pressed",
    ].join("\n"),
  ) + more.map((step) => `    ${step}\n`).join("");

/** The story's play, its button saying `story`, and `more` steps passed after its own. */
const played = (story: string, more: readonly string[]) => {
  const { status, steps } = pressed(story);
  return { status, steps: [...steps, ...more.map((step) => `✓ ${step}`)] };
};

const twice = ['Then the button says "Primary"'];

export default testCase({
  name: "a feature saved while its story is open: the page plays the story once, its new steps at its new line, in place",
  // Each save is one hot update, the stories module's (the feature is written in it): a story
  // rendered and played once, never again as its play runs (no console, no error).
  files: project({ "features/button.feature": buttonFeature() }),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, { story: pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "features/button.feature",
      text: feature("Primary", 1, twice),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, { story: played("Primary", twice) }),
        ),
      ],
    },
    {
      file: "features/button.feature",
      text: feature("Secondary", 3, []),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, { story: pressed("Secondary") }),
        ),
      ],
    },
    {
      file: "features/button.feature",
      text: feature("Primary", 0, twice),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, { story: played("Primary", twice) }),
        ),
      ],
    },
  ],
});
