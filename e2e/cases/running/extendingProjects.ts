import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { extendingProjects } from "../configs.ts";

export default testCase({
  name: "one plugin in the root config serves the projects extending it, one in node, one in the browser",
  // Its config has both: one run.
  modes: ["node"],
  config: extendingProjects,
  files: {
    "features/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step in {word}", (_world, where) => {
  const inPage = typeof document !== "undefined";
  if (inPage !== (where === "browser")) {
    throw new Error(\`ran in the \${inPage ? "page" : "worker"}\`);
  }
});
`,
    "features/node/a.feature": `
Feature: Node

  Scenario: In node
    Given a step in node
`,
    "features/browser/b.feature": `
Feature: Browser

  Scenario: In the browser
    Given a step in browser
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Node > In node": "passed",
        "Browser > In the browser": "passed",
      }),
    ),
  ],
});
