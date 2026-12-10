import { meta } from "../../utils/cases.ts";

export default meta({
  modes: ["node"],
  description:
    "Cucumber's own support code (`defineSupport({ compatibility: [\"@cucumber/cucumber\"] })`, read by main before it\nruns, node mode): `@cucumber/cucumber`'s methods as cucumber runs them (`this` the World `defineSupport`'s\n`world` makes, its tag expressions, its checks), with the plugin's own in one order, and what the plugin\ndoesn't support refused at the call.",
});

/** The support file that says so: `defineSupport`'s `compatibility` alone (no World, no context). */
export const compatible = `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport({ compatibility: ["@cucumber/cucumber"] });
`;

/**
 * The support file that says so, with cucumber's World (its attachments none) and the run's context
 * (`{ parameters }`), as the docs write them.
 */
export const cucumberWorld = `
import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";

const attachments = { attach: () => undefined, log: () => undefined, link: () => undefined };

defineSupport({
  compatibility: ["@cucumber/cucumber"],
  context: ({ parameters }) => ({ parameters }),
  world: ({ parameters }) => new World({ parameters: structuredClone(parameters), ...attachments }),
});
`;

// A log of what ran (`log.txt`, at the project's root).
export const log = `
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const logFile = fileURLToPath(new URL("../../log.txt", import.meta.url));

export const log = (line: string) => {
  appendFileSync(logFile, \`\${line}\\n\`);
};
`;

export const feature = `
Feature: Cart

  @a
  Scenario: Adding
    Given an empty cart
    When I add a red ball
    Then the cart has 1 item
`;
