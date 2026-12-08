import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { happyDom } from "../configs.ts";
import { page, steps, support } from "./_meta.ts";

export default testCase({
  name: "the run's `environment` is every feature's",
  config: happyDom,
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/page.feature": page,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Page > Clicking": "passed",
        "Page > Clicking again": "passed",
      }),
    ),
  ],
});
