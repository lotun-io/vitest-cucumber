// Vitest restarts as its config file changes: everything closed, its config resolved again (the
// plugin made again, with its new options), every file run. The plugin follows the new Vitest: a
// support file saved after it still reruns the feature files.
import { testCase, textIn } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { configFile } from "../configs.ts";

/** The project's config file, its greeting "hello" (its own says "bye"). */
const hello = textIn(
  configFile.files?.["vitest.config.ts"] ?? "",
  "node",
  "vitest.config.ts",
).replace('"bye"', '"hello"');

/** The greeting step, its error `message` when the greeting isn't "hello". */
const greeting = (message: string) => `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Then } = defineSupport((sb) =>
  sb
    .context(({ parameters }) => ({ parameters: parameters as { greeting: string } }))
    .world(({ context }) => context),
);

Then("the greeting is hello", ({ world }) => {
  if (world.parameters.greeting !== "hello") {
    throw new Error(\`${message}: \${world.parameters.greeting}\`);
  }
});
`;

export default testCase({
  name: "the config file saved restarts Vitest with the plugin's new options; a support file saved after it still reruns",
  // Its config file is a node project's.
  modes: ["node"],
  config: configFile,
  files: {
    "features/steps/greeting.ts": greeting("greeted with"),
    "features/greeting.feature": `
Feature: Greeting

  Scenario: Hello
    Then the greeting is hello
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Greeting > Hello": { state: "failed", error: "greeted with: bye" },
      }),
    ),
  ],
  watch: [
    {
      file: "vitest.config.ts",
      text: hello,
      expect: [expect.vitest(expect.tests({ "Greeting > Hello": "passed" }))],
    },
    {
      file: "features/steps/greeting.ts",
      text: greeting("after the restart, greeted with").replace(
        '!== "hello"',
        '=== "hello"',
      ),
      expect: [
        expect.vitest(
          expect.tests({
            "Greeting > Hello": {
              state: "failed",
              error: "after the restart, greeted with: hello",
            },
          }),
        ),
      ],
    },
  ],
});
