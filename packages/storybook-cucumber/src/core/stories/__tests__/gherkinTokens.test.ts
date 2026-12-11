import { expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { gherkinSpans, gherkinTokens } from "../gherkinTokens.ts";

/** Feature `lines`' text and its parsed document. */
const parsed = (lines: readonly string[]) => {
  const source = lines.join("\n");
  const plan = planOf(source, "features/Cart.feature");
  const document = plan.gherkin?.document;
  if (!document) {
    throw new Error("not parsed");
  }
  return { source, document };
};

/** Each token as `<line>:<character> <type> <its text>`. */
const shown = (lines: readonly string[]) => {
  const { source, document } = parsed(lines);
  return gherkinTokens(source, document).map(
    ({ line, character, length, type }) =>
      `${line}:${character} ${type} ${(lines[line] ?? "").slice(character, character + length)}`,
  );
};

const cart = [
  "@ui @tag(!dev)",
  "Feature: Cart",
  "  # a comment",
  "  Background:",
  '    Given the stories of "src/Cart.stories.ts"',
  "",
  "  Rule: Paying",
  "    Scenario Outline: Paying <amount>",
  "      When I pay <amount> with:",
  '        """json',
  '        {"card": 1}',
  '        """',
  "      Then the table:",
  "        | a | b |",
  "        | 1 | 2 |",
  "",
  "      Examples:",
  "        | amount |",
  "        | 3      |",
];

test("a feature's tokens: its tags, keywords, comments, a step's placeholders, a doc string (its delimiters, media type and lines), table cells, an Examples table's header as properties", () => {
  expect(shown(cart)).toEqual([
    "0:0 type @ui",
    "0:4 type @tag(!dev)",
    "1:0 keyword Feature",
    "2:0 comment   # a comment",
    "3:2 keyword Background",
    "4:4 keyword Given ",
    "6:2 keyword Rule",
    "7:4 keyword Scenario Outline",
    "8:6 keyword When ",
    "8:17 variable <amount>",
    '9:8 string """',
    "9:11 type json",
    '10:8 string {"card": 1}',
    '11:8 string """',
    "12:6 keyword Then ",
    "13:10 string a",
    "13:14 string b",
    "14:10 string 1",
    "14:14 string 2",
    "16:6 keyword Examples",
    "17:10 property amount",
    "18:10 string 3",
  ]);
});

test("a dialect's keywords as the parser read them", () => {
  expect(
    shown([
      "# language: sk",
      "Požiadavka: Košík",
      "  Scenár: Pridanie",
      "    Pokiaľ mám košík",
      "    Tak je prázdny",
    ]),
  ).toEqual([
    "1:0 keyword Požiadavka",
    "2:2 keyword Scenár",
    "3:4 keyword Pokiaľ ",
    "4:4 keyword Tak ",
  ]);
});

test("a description is no token: a feature's, a Rule's, a scenario's, an Examples'", () => {
  expect(
    shown([
      "Feature: Cart",
      "  A cart holds lines.",
      "",
      "  Rule: Lines",
      "    A line is a product and its quantity.",
      "",
      "    Scenario Outline: Adding <count>",
      "      Its lines grow.",
      "",
      "      When I add <count>",
      "",
      "      Examples: Small",
      "        One or two.",
      "",
      "        | count |",
      "        | 1     |",
    ]),
  ).toEqual([
    "0:0 keyword Feature",
    "3:2 keyword Rule",
    "6:4 keyword Scenario Outline",
    "9:6 keyword When ",
    "9:17 variable <count>",
    "11:6 keyword Examples",
    "14:10 property count",
    "15:10 string 1",
  ]);
});

test("the spans: each token at its offset in the text, a tag's class `type.tag`", () => {
  const { source, document } = parsed(cart);
  const spans = gherkinSpans(source, document);
  expect(
    spans.map(([offset, length, kind]) => [
      kind,
      source.slice(offset, offset + length),
    ]),
  ).toEqual(
    shown(cart).map((token) => {
      const [, type = "", text = ""] = /^\S+ (\S+) (.*)$/s.exec(token) ?? [];
      return [type === "type" ? "type.tag" : type, text];
    }),
  );
});
