import { meta } from "../../utils/cases.ts";
import { expectModule } from "../expectModule.ts";

export { expectModule };

export default meta({
  description:
    "A scenario's errors as Vitest prints them: a step's at its Gherkin line, then the user's code,\nwithout the plugin's frames (cucumber's backtrace keeps them). In each browser engine too: their\nstacks differ.",
  modes: [
    "node",
    "browser",
    "browser-firefox",
    "browser-webkit",
    "storybook",
    "storybook-firefox",
    "storybook-webkit",
    "storybook-ui-build",
    "storybook-ui-dev",
  ],
});

// The files its cases share: steps that fail (their errors the user's), hooks that fail.
export const steps = `
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect } from "../support/expect.ts";

const { Given, Before, After } = defineSupport();

Given("a step that fails", () => {
  expect(2).toBe(3);
});
Given("the total is {int}", (_, total) => {
  expect(3).toBe(total);
});
Given("a step that throws a string", () => {
  throw "boom";
});
Given("two sets differ", () => {
  expect(new Set([1])).toEqual(new Set([2]));
});
Before({ tags: "@failingHook" }, () => {
  throw new Error("the hook failed");
});
Given("a step that throws an AggregateError", () => {
  throw new AggregateError([new Error("first"), new Error("second")], "two failed");
});
After({ tags: "@failingAfter" }, () => {
  throw new Error("the After hook failed");
});
Given("a step that isn't done", ({ scenario }) => scenario.pending());
`;

export const feature = `
Feature: Errors

  Scenario: Failing
    Given a step that fails
`;
