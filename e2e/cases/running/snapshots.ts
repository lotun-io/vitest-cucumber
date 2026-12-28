// A step's `toMatchSnapshot()` belongs to the running scenario's test: a scenario that waits before
// its snapshot doesn't get the next one's.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { newSnapshots } from "../configs.ts";

export default testCase({
  name: "a step's snapshots are saved under its own scenario's name",
  config: newSnapshots,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

const { Given, Then } = defineSupport();

Given("a slow step", () => new Promise((resolve) => setTimeout(resolve, 50)));
Then("{string} matches its snapshot", (_, text) => {
  expect(text).toMatchSnapshot();
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Adding
    Given a slow step
    Then "added" matches its snapshot

  Scenario: Removing
    Then "removed" matches its snapshot
    And "empty" matches its snapshot
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Adding": "passed", "Cart > Removing": "passed" }),
      expect.written(
        "features/__snapshots__/cart.feature.snap",
        `
// Vitest Snapshot v1, https://vitest.dev/guide/snapshot.html

exports[\`Cart > Adding 1\`] = \`"added"\`;

exports[\`Cart > Removing 1\`] = \`"removed"\`;

exports[\`Cart > Removing 2\`] = \`"empty"\`;
`,
      ),
    ),
  ],
});
