import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "./_meta.ts";

export default testCase({
  name: "a package on another instance of cucumber (its own copy): cucumber's own error (an invalid installation), at the package's call",
  files: {
    "features/support/compatible.ts": compatible,
    "node_modules/other-steps/package.json": `{
  "name": "other-steps",
  "type": "module",
  "exports": "./index.js"
}
`,
    // Another instance, as a copy of its own would be: cucumber loaded again, its modules' cache
    // entries cleared first.
    "node_modules/other-steps/index.js": `
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
for (const file of Object.keys(require.cache)) {
  if (/@cucumber[\\\\/]cucumber/.test(file)) delete require.cache[file];
}
const { Given } = require("@cucumber/cucumber");

Given("anything", function () {});
`,
    "features/support/steps.ts": `
import "other-steps";
`,
    "features/any.feature": `
Feature: Any

  Scenario: One
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Any > One": "skipped" }),
      expect.fileError(
        "features/any.feature",
        /You're calling functions \(e\.g\. "Given"\) on an instance of Cucumber that isn't running \(status: PENDING\)\.\n.*\n.*\n.*depending on a different instance of Cucumber/,
      ),
      expect.output(" ❯ node_modules/other-steps/index.js:9:1"),
    ),
  ],
});
