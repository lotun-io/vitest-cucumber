import { meta } from "../../utils/cases.ts";

export default meta({
  modes: ["node"],
  description:
    "Cucumber's own support code (`cucumberCompatibility(\"@cucumber/cucumber\")` in the project's plugins, node\nmode): `@cucumber/cucumber`'s methods the plugin's, recording each call, run as cucumber runs them (`this`\nthe World `defineSupport`'s `world` makes, its tag expressions, its checks), with the plugin's own in one\norder; cucumber's settings calls ignored, each warned of, and what the plugin doesn't support\nrefused at the call.",
});

/** Cucumber's World (its attachments none) and the run's context (`{ parameters }`), as the docs write them. */
export const cucumberWorld = `
import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";

const attachments = { attach: () => undefined, log: () => undefined, link: () => undefined };

defineSupport((sb) =>
  sb
    .context(({ parameters }) => ({ parameters }))
    .world(({ context: { parameters } }) => new World({ parameters: structuredClone(parameters), ...attachments })),
);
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
