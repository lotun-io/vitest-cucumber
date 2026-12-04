import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { page, steps, support } from "./_meta.ts";

export default testCase({
  name: "a DOM environment's document is the steps' and hooks'",
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/page.feature": `# @vitest-environment <environment>${page}`,
  },
  examples: [{ environment: "jsdom" }, { environment: "happy-dom" }],
  expect: [
    tests({ "Page > Clicking": "passed", "Page > Clicking again": "passed" }),
  ],
});
