import { meta } from "../../utils/cases.ts";

export default meta({
  modes: ["node"],
  description:
    "Node mode runs a feature in each of Vitest's test environments (`node`, `jsdom`, `happy-dom`, `edge-runtime`),\nfor the whole run (`environment`) or a feature file of its own: Vitest reads a `@vitest-environment` comment from\nthe file's text, a Gherkin comment too. A DOM environment's `document` is the steps' and hooks'.",
});

// The files its cases share: a cart's World, a page's steps.
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Before, Given, When, Then } = defineSupport((sb) =>
  sb.world(() => ({ items: 0, clicks: 0 })),
);
`;

export const steps = `
import { expect } from "vitest";
import { Before, Given, Then, When } from "../support/api.ts";

Given("{int} items in the cart", ({ world }, items) => {
  world.items += items;
});
Then("the cart has {int} items", ({ world }, items) => {
  expect(world.items).toBe(items);
});
Then("there is no document", () => {
  expect(typeof document).toBe("undefined");
});

Before({ tags: "@page" }, () => {
  document.body.replaceChildren();
});
Given("a button on the page", ({ world }) => {
  const button = document.createElement("button");
  button.textContent = "Add";
  button.addEventListener("click", () => {
    world.clicks += 1;
  });
  document.body.append(button);
});
When("I click it {int} times", (_, times) => {
  for (let click = 0; click < times; click += 1) {
    document.querySelector("button")?.click();
  }
});
Then("it was clicked {int} times", ({ world }, times) => {
  expect(world.clicks).toBe(times);
  expect(document.querySelectorAll("button")).toHaveLength(1);
});
`;

/** A feature that clicks a button on the page, twice (the page emptied before each). */
export const page = `
@page
Feature: Page

  Scenario: Clicking
    Given a button on the page
    When I click it 2 times
    Then it was clicked 2 times

  Scenario: Clicking again
    Given a button on the page
    When I click it 1 times
    Then it was clicked 1 times
`;
