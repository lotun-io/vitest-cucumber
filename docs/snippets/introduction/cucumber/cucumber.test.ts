// The Introduction's `@cucumber/cucumber` side (`./features/support/`), run by cucumber-js itself on
// the plugin side's feature file (`../plugin/features/cart.feature`), which the plugin's side passes
// too: each pair on the page does the same. Not quoted.
import { loadConfiguration, runCucumber } from "@cucumber/cucumber/api";
import { PassThrough } from "node:stream";
import { expect, test } from "vitest";

test("cucumber-js passes the plugin side's feature file", async () => {
  const environment = { cwd: import.meta.dirname, stdout: new PassThrough() };
  const { runConfiguration } = await loadConfiguration(
    {
      provided: {
        paths: ["../plugin/features/cart.feature"],
        import: ["features/support/*.ts"],
      },
    },
    environment,
  );
  let scenarios = 0;
  const { success } = await runCucumber(runConfiguration, environment, (envelope) => {
    if (envelope.testCaseFinished) scenarios += 1;
  });
  expect({ success, scenarios }).toEqual({
    success: true,
    scenarios: 1,
  });
});
