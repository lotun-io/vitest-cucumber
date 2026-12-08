import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Vitest's filters on feature files: `file:line` at a scenario's, an example's, an outline's or a\nrule's line, `-t`, `--tags-filter`, and `vitest list` with each.",
  modes: ["node", "browser", "storybook"],
});

// The files its cases share: a cart's scenarios, an outline and a rule (its lines: Adding 5,
// Removing 8, the outline 11, its examples 17 and 18, the rule 20, A coupon 22).
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Then } = defineSupport();
`;

export const steps = `
import { Then } from "../support/api.ts";

Then("a step passes", () => {});
`;

export const cart = `
@cart
Feature: Cart

  @smoke
  Scenario: Adding
    Then a step passes

  Scenario: Removing
    Then a step passes

  Scenario Outline: Paying <method>
    Then a step passes

    @smoke
    Examples:
      | method |
      | card   |
      | cash   |

  Rule: Discounts

    Scenario: A coupon
      Then a step passes
`;

export const files = {
  "features/support/api.ts": support,
  "features/steps/steps.ts": steps,
  "features/cart.feature": cart,
};

/** The cart's tests by name, each `passed` if `run` has it, else `skipped`. */
export const ran = (...run: string[]) =>
  Object.fromEntries(
    [
      "Cart > Adding",
      "Cart > Removing",
      "Cart > Paying <method> > Paying card",
      "Cart > Paying <method> > Paying cash",
      "Cart > Discounts > A coupon",
    ].map((name) => [name, run.includes(name) ? "passed" : "skipped"] as const),
  );
