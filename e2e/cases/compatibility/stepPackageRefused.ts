import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "./_meta.ts";

export default testCase({
  name: "a package's cucumber call the plugin doesn't support: its error's frames from the package's line (none of cucumber's), Vitest's code frame the support file's import (none of a package's)",
  files: {
    "features/support/compatible.ts": compatible,
    "node_modules/timeout-steps/package.json": `{
  "name": "timeout-steps",
  "type": "module",
  "exports": "./index.js",
  "peerDependencies": { "@cucumber/cucumber": "*" }
}
`,
    "node_modules/timeout-steps/index.js": `
import { setDefaultTimeout } from "@cucumber/cucumber";

setDefaultTimeout(1000);
`,
    "features/support/steps.ts": `
import "timeout-steps";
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
        "[@lotun/vitest-cucumber] setDefaultTimeout isn't supported, set Vitest's testTimeout and hookTimeout instead",
      ),
      expect.output(
        'instead\n ❯ node_modules/timeout-steps/index.js:3:1\n ❯ features/support/steps.ts:1:1\n      1| import "timeout-steps";\n       | ^',
      ),
    ),
  ],
});
