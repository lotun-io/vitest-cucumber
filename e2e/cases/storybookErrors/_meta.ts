import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "A feature's broken links to its stories (the Storybook steps) fail its own test file, at the step\nor scenario to fix, the project's other features running, and stop `storybook build` with the same\nerror; a support file the addon can't read fails every feature.",
  modes: ["storybook", "storybook-ui-build", "storybook-ui-dev"],
});

// Its cases' project: the `storybook` topic's (its support code, Storybook steps, button and stories).
export { project } from "../storybook/_meta.ts";

/** The head of a feature's links' error: a list, each broken link a member at its place. */
export const linksError =
  "[@lotun/storybook-cucumber] feature file can't be linked to stories";
