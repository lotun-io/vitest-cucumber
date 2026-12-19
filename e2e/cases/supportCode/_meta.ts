import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "The support code's API (`defineSupport()`): the World, step arguments (an expression's, a regular\nexpression's, a step's data last), parameter types given the World, and what a definition can't do:\nmatch ambiguously, be made twice, outside its file's loading, or throw as its file loads.",
  modes: [
    "node",
    "browser",
    "storybook",
    "storybook-ui-build",
    "storybook-ui-dev",
  ],
});

/**
 * The project's API file: `defineSupport()`'s functions exported, its builder's calls as written
 * after `sb` (`({ world: … })`, `.parameterType(…)`); none, no builder.
 */
export const api = (builder = "") => `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, When, Then, Before } = defineSupport(${
  builder &&
  `(sb) =>
  sb${builder},
`
});
`;
