import { meta } from "../../utils/cases.ts";

export default meta({
  modes: ["node"],
  description:
    "Cucumber's own support code (`compatibility: [\"@cucumber/cucumber\"]`, node mode): `@cucumber/cucumber`'s\nmethods as cucumber runs them (`this` the World, its tag expressions, its checks), with the plugin's own\nin one order, and what the plugin doesn't support refused at the call.",
});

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
