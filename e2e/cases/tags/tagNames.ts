import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "@tag(<name>) is the tag <name> exactly as written",
  files: project({
    "features/named.feature": `
Feature: Named

  @tag(dev) @tag(@smoke)
  Scenario: Named tags
    Then a step passes
`,
  }),
  expect: [
    tests({
      "Named > Named tags": { state: "passed", tags: ["dev", "@smoke"] },
    }),
  ],
});
