import { expect, test } from "vitest";
import { planOf } from "../../../__tests__/planOf.ts";
import { gherkinSpans, gherkinTokens } from "../gherkinTokens.ts";

/** Feature `lines`' text (`file`'s) and its parsed document. */
const parsed = (lines: readonly string[], file = "features/Cart.feature") => {
  const source = lines.join("\n");
  const plan = planOf(source, file);
  const document = plan.gherkin?.document;
  if (!document) {
    throw new Error("not parsed");
  }
  return { source, document };
};

/** Each token as `<line>:<character> <type> <its text>`. */
const shown = (lines: readonly string[], file?: string) => {
  const { source, document } = parsed(lines, file);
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

test("a tag Gherkin cuts at its second @ is one token, tags written as one two", () => {
  expect(
    shown(["@ui @tag(!@smoke) @a@b", "Feature: Cart"]).filter((token) =>
      token.includes(" type "),
    ),
  ).toEqual([
    "0:0 type @ui",
    "0:4 type @tag(!@smoke)",
    "0:18 type @a",
    "0:20 type @b",
  ]);
});

test("tags after one with an emoji are at their own place in the line, in a Markdown feature too", () => {
  expect(
    shown(["@🛒 @b @🛒🛒 @c", "Feature: Cart"]).filter((token) =>
      token.includes(" type "),
    ),
  ).toEqual(["0:0 type @🛒", "0:4 type @b", "0:7 type @🛒🛒", "0:13 type @c"]);
  expect(
    shown(["`@🛒` `@b`", "# Feature: Cart"], "features/Cart.feature.md").filter(
      (token) => token.includes(" type "),
    ),
  ).toEqual(["0:1 type @🛒", "0:7 type @b"]);
});

test("a table cell is marked as it's written: with its escapes, up to its own end", () => {
  expect(
    shown([
      "Feature: Cart",
      "  Scenario: Cells",
      "    Given the table:",
      String.raw`      | 🛒 | c\|d | e\\ | g\nh |  | last |`,
    ]).filter((token) => token.includes(" string ")),
  ).toEqual([
    "3:8 string 🛒",
    String.raw`3:13 string c\|d`,
    String.raw`3:20 string e\\`,
    String.raw`3:26 string g\nh`,
    "3:34 string ",
    "3:36 string last",
  ]);
});

test("a doc string's lines end at its closing delimiter: one with no line, one empty line, an escaped delimiter in it, backticks", () => {
  expect(
    shown([
      "Feature: Notes",
      "  Scenario: Empty",
      "    Given no line:",
      '      """',
      '      """',
      "    And an empty line:",
      '      """',
      "",
      '      """',
      "    And a quoted delimiter:",
      '      """',
      '      \\"\\"\\" inside',
      '      """',
      "    And backticks:",
      "      ```md",
      "      text",
      "      ```",
      "    Then the next step",
    ]),
  ).toEqual([
    "0:0 keyword Feature",
    "1:2 keyword Scenario",
    "2:4 keyword Given ",
    '3:6 string """',
    '4:6 string """',
    "5:4 keyword And ",
    '6:6 string """',
    "7:0 string ",
    '8:6 string """',
    "9:4 keyword And ",
    '10:6 string """',
    '11:6 string \\"\\"\\" inside',
    '12:6 string """',
    "13:4 keyword And ",
    "14:6 string ```",
    "14:9 type md",
    "15:6 string text",
    "16:6 string ```",
    "17:4 keyword Then ",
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
