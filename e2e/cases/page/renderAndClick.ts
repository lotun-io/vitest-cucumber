import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "steps render and click in the page",
  files: {
    "features/steps/counter.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";

const { Given, When, Then } = defineSupport();

Given("a counter is rendered", () => {
  document.body.innerHTML = '<button type="button">Increment</button><output>0</output>';
  const output = document.querySelector("output")!;
  document.querySelector("button")!.addEventListener("click", () => {
    output.textContent = String(Number(output.textContent) + 1);
  });
});
When("I click {string}", async (_world, name) => {
  await userEvent.click(page.getByRole("button", { name }));
});
Then("the count is {int}", async (_world, count) => {
  await expect.element(page.getByRole("status")).toHaveTextContent(String(count));
});
`,
    "features/counter.feature": `
Feature: Counter

  Scenario: Clicking
    Given a counter is rendered
    When I click "Increment"
    And I click "Increment"
    Then the count is 2
`,
  },
  expect: [expect.vitest(expect.tests({ "Counter > Clicking": "passed" }))],
});
