import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing BeforeAll hook's error has its cause",
  files: project(
    `
import { BeforeAll } from "./api.ts";

BeforeAll(() => {
  throw new Error("no shop", { cause: new TypeError("the database is down") });
});
`,
    {
      "features/run.feature": `
Feature: Run

  Scenario: One
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Run > One": "skipped" }),
      expect.output("Error: no shop"),
      expect.output("Caused by: TypeError: the database is down"),
    ),
    expect.storybook.ui(
      expect.skipped(
        "an error's cause is Vitest's output, a story shows its message",
      ),
    ),
  ],
});
