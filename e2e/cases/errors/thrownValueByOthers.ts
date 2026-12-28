// A thrown value that isn't an error has no stack: the plugin's error says what threw it and where
// (`packages/vitest-cucumber/src/worker/scenario/outcome.ts`), for a step what ran for it too.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a value thrown by a step's hook, a transformer or an AfterAll hook: its name, its step's line, its definition",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeStep, AfterStep, AfterAll } = defineSupport((sb) =>
  sb
    .parameterType("item", { regexp: /bag/ }, () => {
      throw "no item";
    })
    .define(({ Given }) => {
      Given("a step", () => {});
      Given("a {item}", () => {});
    }),
);

BeforeStep({ tags: "@failingBeforeStep" }, () => {
  throw "not ready";
});
AfterStep({ tags: "@failingAfterStep" }, () => {
  throw "not done";
});
AfterAll(() => {
  throw "not closed";
});
`,
    "features/values.feature": `
Feature: Values

  @failingBeforeStep
  Scenario: BeforeStep
    Given a step

  @failingAfterStep
  Scenario: AfterStep
    Given a step

  Scenario: Transformer
    Given a bag
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Values > BeforeStep": { state: "failed", error: "BeforeStep" },
        "Values > AfterStep": { state: "failed", error: "AfterStep" },
        "Values > Transformer": { state: "failed", error: "{item}" },
      }),
      expect.fileError("features/values.feature", "AfterAll"),
      expect.output("❯ features/values.feature:5:5\n"),
      expect.output(/❯ (?:module code )?features\/steps\/steps\.ts:14:1\n/),
      expect.output("Caused by: not ready"),
      expect.output("❯ features/values.feature:9:5\n"),
      expect.output(/❯ (?:module code )?features\/steps\/steps\.ts:17:1\n/),
      expect.output("Caused by: not done"),
      expect.output("❯ features/values.feature:12:5\n"),
      expect.output(/❯ .*features\/steps\/steps\.ts:5:\d+\n/),
      expect.output("Caused by: no item"),
      expect.output(/❯ (?:module code )?features\/steps\/steps\.ts:20:1\n/),
      expect.output("Caused by: not closed"),
    ),
    // A step hook runs outside its step's row: the story's error alone says it failed.
    expect.storybook.ui(
      expect.stories({
        "empty-feature-values--before-step": {
          status: "failed",
          steps: [],
          error: "BeforeStep",
        },
        "empty-feature-values--after-step": {
          status: "failed",
          steps: ["✓ Given a step"],
          error: "AfterStep",
        },
        "empty-feature-values--transformer": {
          status: "failed",
          steps: ["✗ Given a bag"],
          error: "{item}",
        },
      }),
    ),
  ],
});
