import { expect, test } from "vitest";
import type { FeatureSuite } from "../../../types/feature.ts";
import { treeCalls } from "../treeCalls.ts";

const calls = {
  describe: ({ name }: FeatureSuite) =>
    `describe(${JSON.stringify(name)}, () => {`,
  test: ({ name }: { name: string }) =>
    `scenarioTest(${JSON.stringify(name)});`,
};

const prelude =
  "import { feature } from 'x'; const { describe, scenarioTest } = feature();";

/** Where generated line `line` (1-based), column `column` (0-based) maps to: its line and column. */
const mappedAt = (
  code: ReturnType<typeof treeCalls>,
  line: number,
  column: number,
) => {
  const segments =
    code.generateDecodedMap({ hires: false }).mappings[line - 1] ?? [];
  const segment = segments.findLast(([generated]) => generated <= column);
  if (!segment) {
    return undefined;
  }
  const [, , sourceLine = -1, sourceColumn = -1] = segment;
  return { line: sourceLine + 1, column: sourceColumn + 1 };
};

test("the prelude is first on the feature's line, mapped to its `Feature:` keyword", () => {
  const content = [
    "# language: en",
    "@cart",
    "Feature: Cart",
    "",
    "  Scenario: Adding",
    "    Given a step",
  ].join("\n");
  const tree: FeatureSuite = {
    name: "Cart",
    keyword: "Feature",
    line: 3,
    column: 1,
    children: [
      { name: "Adding", keyword: "Scenario", line: 5, column: 3, tags: [] },
    ],
  };
  const code = treeCalls({ content, tree, prelude, calls });
  const lines = code.toString().split("\n");
  expect(lines).toEqual([
    "",
    "",
    `${prelude} describe("Cart", () => {`,
    "",
    'scenarioTest("Adding"); });',
    "",
  ]);
  // The prelude's call (`feature(`), as Vitest locates a frame in it.
  expect(mappedAt(code, 3, (lines[2] ?? "").indexOf("feature("))).toEqual({
    line: 3,
    column: 1,
  });
});

test("a line separator that ends no line in Gherkin (U+2028, U+2029, a `\\r` alone): what's after it still at its own line; `\\r\\n` too", () => {
  const tree: FeatureSuite = {
    name: "Cart",
    keyword: "Feature",
    line: 1,
    column: 1,
    children: [
      { name: "Adding", keyword: "Scenario", line: 4, column: 3, tags: [] },
    ],
  };
  for (const separator of ["\u2028", "\u2029", "\r"]) {
    for (const lineEnd of ["\n", "\r\n"]) {
      const content = [
        "Feature: Cart",
        `  Copied${separator}text`,
        "",
        "  Scenario: Adding",
        "    Given a step",
      ].join(lineEnd);
      const code = treeCalls({ content, tree, calls });
      expect(mappedAt(code, 4, 0)).toEqual({ line: 4, column: 3 });
    }
  }
});

test("an unnamed feature: the prelude alone on its line, its scenarios the file's", () => {
  const content = ["Feature:", "  Scenario: Adding", "    Given a step"].join(
    "\n",
  );
  const tree: FeatureSuite = {
    name: "",
    keyword: "Feature",
    line: 1,
    column: 1,
    children: [
      { name: "Adding", keyword: "Scenario", line: 2, column: 3, tags: [] },
    ],
  };
  const code = treeCalls({ content, tree, prelude, calls });
  expect(code.toString().split("\n")).toEqual([
    prelude,
    'scenarioTest("Adding");',
    "",
  ]);
  expect(mappedAt(code, 1, prelude.indexOf("feature("))).toEqual({
    line: 1,
    column: 1,
  });
});
