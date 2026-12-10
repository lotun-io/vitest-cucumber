import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Vitest in watch mode: a feature file saved reruns it; a support file saved, added or deleted\nreruns the feature files with the support code as it is now (a first run whose support code throws\ntoo); a feature file added runs with its new tags.",
  modes: ["node", "browser"],
});

// The files its cases share: the plugin's API, a step file, a feature (its two steps: one the
// step file defines, the other defined by a file a case adds).
export const api = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Then } = defineSupport();
`;

export const steps = `
import { Given } from "../support/api.ts";

Given("an empty cart", () => {});
`;

export const cart = `
Feature: Cart

  Scenario: Checking out
    Given an empty cart
    Then the cart is checked out
`;

/** A step file defining the feature's second step, its code `code`. */
export const checkout = (code = "") => `
import { Then } from "../support/api.ts";

Then("the cart is checked out", () => {${code}});
`;
