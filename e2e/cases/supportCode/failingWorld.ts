import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { logModule } from "../logModule.ts";

export default testCase({
  name: "a `world` function that throws fails its scenario with its error",
  files: {
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before, After, BeforeAll } = defineSupport((sb) =>
  sb({
    world: (): { cart: string[] } => {
      throw new Error("no World");
    },
  }),
);
`,
    "features/support/log.ts": logModule,
    "features/steps/steps.ts": `
import { After, Before, BeforeAll, Given } from "../support/api.ts";
import { log } from "../support/log.ts";

BeforeAll(() => log("BeforeAll"));
Before(() => log("Before"));
After(() => log("After"));
Given("a step", () => log("step"));
`,
    "features/world.feature": `
Feature: World

  Scenario: One
    Given a step

  Scenario: Two
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "World > One": { state: "failed", error: "no World" },
        "World > Two": { state: "failed", error: "no World" },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-world--one": {
          status: "failed",
          steps: [],
          error: "no World",
        },
        "empty-feature-world--two": {
          status: "failed",
          steps: [],
          error: "no World",
        },
      }),
    ),
    // No hook of the scenario and no step ran.
    expect.all(expect.written("log.txt", "BeforeAll")),
  ],
});
