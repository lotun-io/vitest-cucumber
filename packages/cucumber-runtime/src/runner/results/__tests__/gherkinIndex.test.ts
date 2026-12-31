// A document's index: its steps, and the document with one scenario alone, from which cucumber plans
// the same as from all of it.
import { buildSupportCode, makeTestPlan } from "@cucumber/core";
import { IdGenerator } from "@cucumber/messages";
import { expect, test } from "vitest";
import { gherkinOf } from "../../../__tests__/gherkinOf.ts";
import { createGherkinIndexes } from "../gherkinIndex.ts";

const { document, pickles } = gherkinOf(
  `Feature: shop
  Background:
    Given a shop

  Scenario: plain
    When it opens

  Scenario Outline: sells <item>
    When it sells <item>

    Examples: fruit
      | item  |
      | apple |
      | pear  |

    Examples: tools
      | item   |
      | hammer |

  Scenario: empty

  Rule: closed
    Background:
      Given it is night

    Scenario: rings
      Then a bell rings

    Scenario Outline: <day>
      * it is <day>

      Examples:
        | day    |
        | Sunday |

  Rule: no background
    Scenario: last
      But it is dark
`,
  "features/shop.feature",
);

const sourceReference = { uri: "features/steps.ts", location: { line: 1 } };
/** What cucumber plans for `pickle`, given `gherkinDocument`: its messages, each step's match. */
const planOf = (
  gherkinDocument: typeof document,
  pickle: (typeof pickles)[number],
) => {
  const supportCodeLibrary = buildSupportCode({
    newId: IdGenerator.incrementing(),
  })
    .beforeHook({ name: "open", fn: () => undefined, sourceReference })
    .step({ pattern: /^(.*)$/, fn: () => undefined, sourceReference })
    .build();
  const plan = makeTestPlan(
    {
      gherkinDocument,
      pickles: [pickle],
      supportCodeLibrary,
      testRunStartedId: "",
    },
    { newId: IdGenerator.incrementing() },
  );
  return {
    name: plan.testCases.map(({ name }) => name),
    steps: plan.testCases.flatMap(({ testSteps }) =>
      testSteps.map(({ name, sourceReference: at }) => ({ name, at })),
    ),
    messages: plan.toEnvelopes(),
  };
};

test("the document with one scenario: planned as from the whole document, a rule's, an outline's and an empty one too", () => {
  const { only } = createGherkinIndexes()(document);
  expect(pickles).toHaveLength(8);
  for (const pickle of pickles) {
    const [id] = pickle.astNodeIds;
    const alone = only(id);
    expect(planOf(alone, pickle)).toEqual(planOf(document, pickle));
    const scenarios = (alone.feature?.children ?? []).flatMap(
      ({ scenario, rule }) => [
        scenario?.id,
        ...(rule?.children ?? []).map((child) => child.scenario?.id),
      ],
    );
    expect(scenarios.filter((each) => each !== undefined)).toEqual([id]);
  }
});

test("a scenario the document hasn't: the whole document", () => {
  const { only } = createGherkinIndexes()(document);
  expect(only("none")).toBe(document);
  expect(only(undefined)).toBe(document);
});

test("every pickle's step is found, by its id; a document is read once", () => {
  const indexes = createGherkinIndexes();
  const { steps } = indexes(document);
  expect(
    pickles.flatMap((pickle) =>
      pickle.steps.map(({ astNodeIds: [id = ""] }) => steps.get(id)?.text),
    ),
  ).toEqual([
    ...["a shop", "it opens"],
    ...["a shop", "it sells <item>"],
    ...["a shop", "it sells <item>"],
    ...["a shop", "it sells <item>"],
    ...["a shop", "it is night", "a bell rings"],
    ...["a shop", "it is night", "it is <day>"],
    ...["a shop", "it is dark"],
  ]);
  expect(indexes(document)).toBe(indexes(document));
  expect(indexes({ ...document })).not.toBe(indexes(document));
});
