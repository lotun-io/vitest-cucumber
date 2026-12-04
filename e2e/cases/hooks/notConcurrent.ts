import { testCase } from "../../utils/cases.ts";
import { tests, written } from "../../utils/expect/index.ts";
import { concurrentSequence } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a feature file's scenarios run one after another, even with Vitest's `sequence.concurrent`",
  config: concurrentSequence,
  files: project(
    `
import { Given, log } from "./api.ts";

Given("a slow step named {word}", async (_world, name) => {
  log(\`start \${name}\`);
  await new Promise((resolve) => setTimeout(resolve, 50));
  log(\`end \${name}\`);
});
`,
    {
      "features/slow.feature": `
Feature: Slow

  Scenario: One
    Given a slow step named one

  Scenario: Two
    Given a slow step named two
`,
    },
  ),
  expect: [
    tests({ "Slow > One": "passed", "Slow > Two": "passed" }),
    written(
      "log.txt",
      `
start one
end one
start two
end two
`,
    ),
  ],
});
