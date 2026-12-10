import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "The plugin's options: a wrong one is the plugin's error as it's made, and Vitest doesn't start.",
  modes: ["node", "browser"],
});

/** A feature file a case's project has (none runs: Vitest doesn't start). */
export const feature = `
Feature: Any

  Scenario: One
    Given anything
`;
