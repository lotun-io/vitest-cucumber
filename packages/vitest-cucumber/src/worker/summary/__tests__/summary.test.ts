import type { InvocationScenario, SupportCall } from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import {
  call,
  cucumberCall,
  scenarioRun,
} from "../../__tests__/scenarioRun.ts";
import { summaryOf } from "../summary.ts";

const passes = () => {};

/** What a step's code gets of its scenario. */
interface UserScenario {
  scenario: Pick<InvocationScenario, "pending">;
}

/** Code that leaves its scenario pending. */
const leavesPending = ({ scenario: { pending } }: UserScenario) => pending();

/** The summary of the first scenario of the feature `source` run on `calls`. */
const summary = async (source: string, calls: SupportCall[], colors = false) =>
  summaryOf({ query: (await scenarioRun(source, calls)).query, colors });

const feature = `Feature: Cart

  Scenario: Paying
    Given a cart
    And a card
`;

test("nothing to summarize: a scenario that passed, one whose only trouble is a failed step", async () => {
  expect(
    await summary(feature, [
      call("Given", 1, "a cart", passes),
      call("Given", 2, "a card", passes),
    ]),
  ).toBeUndefined();
  expect(
    await summary(feature, [
      call("Given", 1, "a cart", () => {
        throw new Error("no cart");
      }),
      call("Given", 2, "a card", passes),
    ]),
  ).toBeUndefined();
});

test("an undefined step: under its heading, then its snippet, an arrow function taking `{ world, scenario }`", async () => {
  expect(await summary(feature, [call("Given", 1, "a cart", passes)])).toBe(
    [
      "Undefined steps:",
      "  And a card",
      "",
      "You can implement missing steps with the snippets below:",
      "",
      'Given("a card", ({ world, scenario }) => {',
      "  // Write code here that turns the phrase above into concrete actions",
      "  return scenario.pending();",
      "});",
    ].join("\n"),
  );
});

test("a pending step: under its heading with its definition's place, the steps after it not listed", async () => {
  expect(
    await summary(feature, [
      call("Given", 1, "a cart", leavesPending),
      call("Given", 2, "a card", passes),
    ]),
  ).toBe("Pending steps:\n  Given a cart # features/steps.ts:1");
});

const every = `Feature: Cart

  Scenario: Paying
    Given a cart
    And two apples
      | name  | price |
      | apple |     2 |
    And the note
      """
      a gift
      """
`;

/**
 * A pending hook, an ambiguous step, two undefined ones, and two definitions with a missing
 * parameter type: one an undefined step could use, one none could.
 */
const everyCalls = [
  cucumberCall("Before", 9, { name: "login" }, () => "pending"),
  call("Given", 1, "a cart", passes),
  call("Given", 2, "a {word}", passes),
  call("Given", 3, "two {fruit}", passes),
  call("Given", 4, "no {coupon}", passes),
];

test("each status under its heading: pending, ambiguous, then undefined with its arguments, the missing parameter types its steps could use, the snippets last", async () => {
  expect(await summary(every, everyCalls)).toBe(
    [
      "Pending steps:",
      "  Before (login) # features/steps.ts:9",
      "",
      "Ambiguous steps:",
      "  Given a cart",
      "      Multiple matching step definitions found:",
      "        • a cart # features/steps.ts:1",
      "        • a {word} # features/steps.ts:2",
      "",
      "Undefined steps:",
      "  And two apples",
      "    | name  | price |",
      "    | apple | 2     |",
      "  And the note",
      '    """',
      "    a gift",
      '    """',
      "",
      "These parameters are missing a parameter type definition:",
      "  'fruit' in 'two {fruit}'",
      "",
      "You can implement missing steps with the snippets below:",
      "",
      'Given("two apples", ({ world, scenario, step }) => {',
      "  // Write code here that turns the phrase above into concrete actions",
      "  return scenario.pending();",
      "});",
      "",
      'Given("the note", ({ world, scenario, step }) => {',
      "  // Write code here that turns the phrase above into concrete actions",
      "  return scenario.pending();",
      "});",
    ].join("\n"),
  );
});

test("with colors: the terminal's own color first, each status in its color, a place gray", async () => {
  const reset = "\u001b[39;49m";
  const cyan = "\u001b[36m";
  const gray = "\u001b[90m";
  const bold = (text: string) => `\u001b[1m${text}\u001b[22m`;
  expect(
    await summary(
      feature,
      [
        call("Given", 1, "a cart", leavesPending),
        call("Given", 2, "a card", passes),
      ],
      true,
    ),
  ).toBe(
    [
      `${reset}${cyan}Pending steps:${reset}`,
      `  ${cyan}${bold("Given ")}a cart${reset} ${gray}# features/steps.ts:1${reset}`,
    ].join("\n"),
  );
});
