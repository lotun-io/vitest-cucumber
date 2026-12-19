import { meta } from "../../utils/cases.ts";
import { logModule } from "../logModule.ts";

export default meta({
  description:
    "Cucumber's hooks around scenarios, steps and the run: their order (Before and BeforeStep as\ndefined, After and AfterStep in reverse, BeforeAll once, AfterAll in reverse at the end), what\neach gets, and what a failing, skipped or pending hook does to its scenario.",
  modes: [
    "node",
    "browser",
    "storybook",
    "storybook-ui-build",
    "storybook-ui-dev",
  ],
});

// The files its cases share: a run's context (what its BeforeAll hooks opened), a World with its
// scenario's name, a log of what ran (`log.txt`, at
// the project's root: `../logModule.ts`), a step logging itself.
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before, After, BeforeStep, AfterStep, BeforeAll, AfterAll } =
  defineSupport((sb) =>
    sb({
      context: ({ parameters }) => ({ parameters, opened: [] as string[] }),
      world: () => ({ name: "" }),
    }),
  );

export { log } from "./log.ts";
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
  "features/support/log.ts": logModule,
  "features/support/hooks.ts": hooks,
  "features/steps/steps.ts": steps,
  ...files,
});
