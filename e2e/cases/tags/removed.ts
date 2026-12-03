import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "@tag(!<name>) takes a tag away, and a later one puts it back",
  files: project({
    "features/removed.feature": `
@slow @cart
Feature: Removed

  @tag(!@slow)
  Scenario: Taken away
    Then a step passes

  @tag(!@slow)
  Rule: Without slow

    @slow
    Scenario: Put back
      Then a step passes

    @tag(!@absent)
    Scenario: Taking away what isn't there
      Then a step passes
`,
  }),
  expect: [
    tests({
      "Removed > Taken away": { state: "passed", tags: ["@cart"] },
      "Removed > Without slow > Put back": {
        state: "passed",
        tags: ["@cart", "@slow"],
      },
      "Removed > Without slow > Taking away what isn't there": {
        state: "passed",
        tags: ["@cart"],
      },
    }),
  ],
});
