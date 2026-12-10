import { describe, expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { featurePlacesOf } from "../featurePlaces.ts";

const source = [
  "Feature: Cart",
  "",
  "  Background:",
  '    Given the stories of "./Cart.stories.ts"',
  "",
  "  Rule: Totals",
  "",
  "    Scenario Outline: Adding <count>",
  '      Given the "Primary" story',
  "",
  "      Examples: Some",
  "        | count |",
  "        |     2 |",
  "  # a comment",
].join("\n");

const placesOf = () => {
  const { gherkin } = planOf(source, "src/Cart.feature");
  if (!gherkin) {
    throw new Error("no Gherkin");
  }
  return featurePlacesOf("/p/src/Cart.feature", gherkin.document);
};

describe("a feature file's places", () => {
  test("each node: what's written there, at its column", () => {
    const { placeOf } = placesOf();
    expect(
      [1, 3, 4, 6, 8, 9, 11, 12, 13].map((line) => {
        const { what, position } = placeOf(line);
        return `${String(position.line)}:${String(position.column)} ${what}`;
      }),
    ).toEqual([
      "1:1 Feature: Cart",
      "3:3 Background:",
      '4:5 Given the stories of "./Cart.stories.ts"',
      "6:3 Rule: Totals",
      "8:5 Scenario Outline: Adding <count>",
      '9:7 Given the "Primary" story',
      "11:7 Examples: Some",
      "12:9 | count |",
      "13:9 | 2 |",
    ]);
  });

  test("a line without a node: its start, named by its number", () => {
    const { placeOf, positionOf } = placesOf();
    expect(placeOf(14)).toEqual({
      what: "line 14",
      position: { file: "/p/src/Cart.feature", line: 14, column: 1 },
    });
    expect(positionOf(2)).toEqual({
      file: "/p/src/Cart.feature",
      line: 2,
      column: 1,
    });
  });
});
