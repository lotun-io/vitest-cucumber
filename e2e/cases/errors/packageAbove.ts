// In WebKit it needs the plugin's own lookup (Vitest's bug: `docs/content/developers/issues.mdx` 60).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { packageAbove } from "../configs.ts";

export default testCase({
  name: "an error thrown in a package installed above the project, in a page: its places, and its cause's, are the package's source, a step's error and an AfterAll hook's",
  // A page alone: only it asks Vite for the package. A Storybook mode's `node_modules` is the
  // `storybook/` workspace's: no package written there.
  modes: ["browser", "browser-firefox", "browser-webkit"],
  config: packageAbove,
  files: {
    "app/features/steps/steps.ts": `
import { AfterAll, Given } from "@lotun/vitest-cucumber";
import { priceOf } from "prices";

AfterAll(() => {
  priceOf();
});
Given("a price", () => {
  priceOf();
});
`,
    "app/features/price.feature": `
Feature: Price

  Scenario: Step
    Given a price
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Price > Step": { state: "failed", error: "no price" } }),
      expect.fileError("features/price.feature", "no price"),
      expect.output("node_modules/prices/src/index.ts:9:"),
      expect.output("node_modules/prices/src/index.ts:6:"),
      expect.outputWithout("prices/dist"),
    ),
  ],
});
