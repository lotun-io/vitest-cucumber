import type { GherkinDocument } from "@lotun/vitest-cucumber/@cucumber/messages";
import { expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { gherkinChildren } from "../gherkinChildren.ts";

/** Each of `document`'s children, by its keyword and name. */
const written = (document: GherkinDocument) =>
  gherkinChildren(document).map(({ background, scenario, rule }) => {
    const child = background ?? scenario ?? rule;
    return `${child?.keyword ?? ""} ${child?.name ?? ""}`;
  });

test("in the order they're written, a rule's own after the rule", () => {
  const { gherkin } = planOf(
    [
      "Feature: Cart",
      "  Background: Open",
      "    Given a step",
      "  Scenario: Empty",
      "  Rule: Totals",
      "    Background: Priced",
      "      Given a step",
      "    Scenario: Sum",
      "  Rule: Taxes",
      "    Scenario: None",
    ].join("\n"),
    "src/Cart.feature",
  );
  expect(gherkin && written(gherkin.document)).toEqual([
    "Background Open",
    "Scenario Empty",
    "Rule Totals",
    "Background Priced",
    "Scenario Sum",
    "Rule Taxes",
    "Scenario None",
  ]);
});

test("a file without a feature has none", () => {
  expect(written({ comments: [] })).toEqual([]);
});
