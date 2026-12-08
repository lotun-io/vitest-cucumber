import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { features } from "./_meta.ts";

export default testCase({
  name: "Gherkin in Markdown (`.feature.md`) runs as a feature file, its tags in backticks: plain ones, `@tag(<name>)` and `@tag(!<name>)`",
  files: {
    ...features,
    "features/cart.feature.md": `
\`@smoke\` \`@tag(dev)\`
# Feature: Cart

\`@tag(!@smoke)\` \`@fast\`
## Scenario: Without smoke

* Given a passing step

## Scenario: Inherited

* Given a passing step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "A > In features": "passed",
        "Cart > Without smoke": { state: "passed", tags: ["dev", "@fast"] },
        "Cart > Inherited": { state: "passed", tags: ["@smoke", "dev"] },
      }),
    ),
  ],
});
