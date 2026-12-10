import { storyNameFromExport, toId } from "storybook/internal/csf";
import { expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { featurePlacesOf } from "../featurePlaces.ts";
import { exportNameOf } from "../featureStories.ts";
import { sameIdErrorsOf } from "../storyIds.ts";
import { asLines } from "./located.ts";

/**
 * The errors of `src/Cart.feature` (its Gherkin `source`): each pickle a story, exported by its
 * name (the plugin's: `exportNameOf`), under the meta id `example-cart-feature-cart`.
 */
const errorsOf = (source: string, names?: string[]) => {
  const { gherkin } = planOf(source, "src/Cart.feature");
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  return sameIdErrorsOf({
    places: featurePlacesOf("/p/src/Cart.feature", gherkin.document),
    document: gherkin.document,
    metaId: "example-cart-feature-cart",
    stories: gherkin.pickles.map(({ name, location }, index) => {
      const shown = names?.[index] ?? name;
      return {
        export: exportNameOf(shown),
        line: location?.line ?? 0,
        name: shown,
      };
    }),
    ids: { toId, storyNameFromExport },
  }).map(asLines("/p"));
};

test("stories with ids of their own: no error", () => {
  expect(
    errorsOf(`Feature: Cart
  Scenario: Log in
    Given a step
  Scenario: Log out
    Given a step
  Scenario Outline: Pay with <card>
    Given a step
    Examples:
      | card |
      | Visa |
      | Amex |
`),
  ).toEqual([]);
});

test("names differing in case or punctuation only: one id, an error naming each and the id", () => {
  expect(
    errorsOf(`Feature: Cart
  Scenario: HTTP request
    Given a step
  Scenario: Http request!
    Given a step
`),
  ).toEqual([
    {
      message: `Scenario: "HTTP request" and Scenario: "Http request!" have the same story id "example-cart-feature-cart--http-request", rename one of them`,
      at: ["src/Cart.feature:2", "src/Cart.feature:4"],
    },
  ]);
});

test("the same name twice, whatever the keyword: an error per id, each scenario at its line with its keyword", () => {
  expect(
    errorsOf(`Feature: Cart
  Example: Log in
    Given a step
  Scenario: Log in
    Given a step
  Scenario: Log out
    Given a step
  Scenario: Log out
    Given a step
`),
  ).toEqual([
    {
      message: `Example: "Log in" and Scenario: "Log in" have the same story id "example-cart-feature-cart--log-in", rename one of them`,
      at: ["src/Cart.feature:2", "src/Cart.feature:4"],
    },
    {
      message: `Scenario: "Log out" and Scenario: "Log out" have the same story id "example-cart-feature-cart--log-out", rename one of them`,
      at: ["src/Cart.feature:6", "src/Cart.feature:8"],
    },
  ]);
});

test("an Outline's rows its name doesn't tell apart: an error, with what tells them apart", () => {
  expect(
    errorsOf(`Feature: Cart
  Scenario Outline: Pay
    Given a step
    Examples:
      | card |
      | Visa |
      | Amex |
`),
  ).toEqual([
    {
      message: `Example: "Pay" and Example: "Pay" have the same story id "example-cart-feature-cart--pay", rename one of them`,
      at: ["src/Cart.feature:6", "src/Cart.feature:7"],
    },
  ]);
});

test("an Outline's row in another language: its language's `Example` keyword", () => {
  expect(
    errorsOf(`# language: de
Funktionalität: Cart
  Szenariogrundriss: Bezahlen
    Angenommen ein Schritt
    Beispiele:
      | karte |
      | Visa  |
      | Amex  |
`),
  ).toEqual([
    {
      message: `Beispiel: "Bezahlen" and Beispiel: "Bezahlen" have the same story id "example-cart-feature-cart--bezahlen", rename one of them`,
      at: ["src/Cart.feature:7", "src/Cart.feature:8"],
    },
  ]);
});

// A feature that can be made has its scenarios' stories alone: a name no other scenario has is no
// error, the broken feature's one story's (story tests only) too.
test("a scenario named as a broken feature's one story: no error", () => {
  expect(
    errorsOf(`Feature: Cart
  Scenario: Vitest cucumber feature
    Given a step
`),
  ).toEqual([]);
});

test("unnamed scenarios, by their keywords: one of each, no error; two of one, an error", () => {
  const unnamed = `Feature: Cart
  Scenario:
    Given a step
  Scenario Outline:
    Given a step
    Examples:
      | n |
      | 1 |
`;
  // As the plugin names them (`featureTree`): a scenario its keyword, an unnamed Outline's row `Example`.
  expect(errorsOf(unnamed, ["Scenario", "Example"])).toEqual([]);
  expect(
    errorsOf(`${unnamed}  Scenario:\n    Given a step\n`, [
      "Scenario",
      "Example",
      "Scenario",
    ]),
  ).toEqual([
    {
      message: `Scenario: "Scenario" and Scenario: "Scenario" have the same story id "example-cart-feature-cart--scenario", rename one of them`,
      at: ["src/Cart.feature:2", "src/Cart.feature:9"],
    },
  ]);
});
