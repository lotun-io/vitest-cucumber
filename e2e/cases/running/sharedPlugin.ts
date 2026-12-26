import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { sharedPlugin } from "../configs.ts";

/** A package's support code, its one step failing anywhere but in `where`. */
const steps = (name: string, where: "page" | "worker") => `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given } = defineSupport();

Given("a step of ${name}", () => {
  const ran = typeof document === "undefined" ? "worker" : "page";
  if (ran !== "${where}") {
    throw new Error(\`ran in the \${ran}\`);
  }
});
`;

const feature = (name: string, rest = "") => `
Feature: ${name}

  Scenario: Its own step
    Given a step of ${name}
${rest}`;

const lateScenario = `
  Scenario: A late step
    Given a late step
`;

export default testCase({
  name: "one plugin value in several projects' plugins runs each with its own support code in its own mode, and a support file added to one reruns that one",
  // Its config has both modes: one run.
  modes: ["node"],
  config: sharedPlugin,
  files: {
    "packages/a/features/steps.ts": steps("a", "worker"),
    "packages/a/features/a.feature": feature("a"),
    "packages/b/features/steps.ts": steps("b", "worker"),
    "packages/b/features/b.feature": feature("b", lateScenario),
    "packages/page/features/steps.ts": steps("page", "page"),
    "packages/page/features/page.feature": feature("page"),
  },
  expect: [
    expect.vitest(
      expect.tests({
        "a > Its own step": "passed",
        "b > Its own step": "passed",
        "b > A late step": { state: "failed", error: "Undefined" },
        "page > Its own step": "passed",
      }),
    ),
  ],
  watch: [
    {
      file: "packages/b/features/late.ts",
      text: `
import { Given } from "./steps.ts";

Given("a late step", () => {});
`,
      expect: [
        expect.vitest(
          expect.tests({
            "b > Its own step": "passed",
            "b > A late step": "passed",
          }),
        ),
      ],
    },
  ],
});
