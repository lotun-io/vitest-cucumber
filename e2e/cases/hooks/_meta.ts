import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Cucumber's hooks around scenarios, steps and the run: their order (Before and BeforeStep as\ndefined, After and AfterStep in reverse, BeforeAll once, AfterAll in reverse at the end), what\neach gets, and what a failing, skipped or pending hook does to its scenario.",
});

// The files its cases share: a World with its scenario's name, a log of what ran (`log.txt`, at
// the project's root), a step logging itself.
export const support = `
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before, After, BeforeStep, AfterStep, BeforeAll, AfterAll } =
  defineSupport({ world: () => ({ name: "" }) });

const logFile = fileURLToPath(new URL("../../log.txt", import.meta.url));

export const log = (line: string) => {
  appendFileSync(logFile, \`\${line}\\n\`);
};
`;

export const steps = `
import { Given, log } from "../support/api.ts";

Given("step {word}", (_world, name) => {
  log(\`step \${name}\`);
});
Given("a step fails", () => {
  throw new Error("the step failed");
});
`;

/** The project's support code and steps, its hooks (`hooks`) and `files`. */
export const project = (hooks: string, files: Record<string, string>) => ({
  "features/support/api.ts": support,
  "features/support/hooks.ts": hooks,
  "features/steps/steps.ts": steps,
  ...files,
});
