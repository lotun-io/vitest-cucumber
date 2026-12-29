import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "a cucumber step's data table or doc string: its last argument, as cucumber passes it, the table cucumber's own `DataTable` (the plugin's step's the plugin's)",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/steps/cart.ts": `
import { DataTable, Given, Then } from "@cucumber/cucumber";
import * as plugin from "@lotun/vitest-cucumber";
import { log } from "../support/log.ts";

const { Given: pluginGiven } = plugin.defineSupport();

Given("the items:", function (table: DataTable) {
  log(\`\${JSON.stringify(table.hashes())} \${String(table instanceof DataTable)}\`);
});
pluginGiven("the prices:", ({ step: { dataTable } }) => {
  log(\`\${JSON.stringify(dataTable?.raw())} \${String(dataTable instanceof plugin.DataTable)}\`);
});
Then("the note for {word}:", function (name: string, note: string) {
  log(\`\${name}: \${note}\`);
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Data
    Given the items:
      | name | price |
      | ball |     2 |
    And the prices:
      | 2 |
    Then the note for ball:
      """
      round
      """
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Data": "passed" }),
      expect.written(
        "log.txt",
        `
[{"name":"ball","price":"2"}] true
[["2"]] true
ball: round
`,
      ),
    ),
  ],
});
