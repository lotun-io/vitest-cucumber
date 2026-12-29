import {
  CucumberExpressionGenerator,
  ParameterType,
  ParameterTypeRegistry,
} from "@cucumber/cucumber-expressions";
import { type PickleStep, PickleStepType } from "@cucumber/messages";
import { expect, test } from "vitest";
import { createPreset } from "../../../presets/presets.ts";
import type { PresetName } from "../../../types/convention.ts";
import { makeSuggestion } from "../suggestion.ts";

/** The snippets for a step of `text`, with the parameter types `defined` (by name: a pattern). */
const snippetsOf = (
  step: Partial<PickleStep> & { text: string },
  defined: Record<string, RegExp> = {},
  syntax: PresetName = "@cucumber/cucumber",
) => {
  const registry = new ParameterTypeRegistry();
  for (const [name, pattern] of Object.entries(defined)) {
    registry.defineParameterType(
      new ParameterType(name, pattern, null, (value: string) => value, true),
    );
  }
  const { makeSnippet } = createPreset(syntax).settings;
  const { snippets } = makeSuggestion({
    newId: () => "id",
    generator: new CucumberExpressionGenerator(() => registry.parameterTypes),
    pickleStep: { id: "step", astNodeIds: [], ...step },
    makeSnippet,
  });
  return snippets.map(({ code }) => code);
};

test("a snippet: the step's function by its keyword's type, its expression, an arrow function with its parameters, cucumber's body", () => {
  expect(
    snippetsOf({ text: 'I pay with "card"', type: PickleStepType.ACTION }),
  ).toEqual([
    [
      "When('I pay with {string}', (string) => {",
      "  // Write code here that turns the phrase above into concrete actions",
      "  return 'pending';",
      "});",
    ].join("\n"),
  ]);
  expect(snippetsOf({ text: "an empty cart" })[0]).toMatch(
    /^Given\('an empty cart', \(\) => \{\n/,
  );
  expect(
    snippetsOf({ text: "it's paid", type: PickleStepType.OUTCOME })[0],
  ).toMatch(/^Then\('it\\'s paid', \(\) => \{\n/);
});

test("a step's data table and doc string: its last parameters, in the feature file's order", () => {
  expect(
    snippetsOf({
      text: "I add 2 items",
      argument: { dataTable: { rows: [] } },
    })[0],
  ).toMatch(/^Given\('I add \{int\} items', \(int, dataTable\) => \{\n/);
  const both = (tableIndex?: number, docStringIndex?: number) =>
    snippetsOf({
      text: "a note",
      argument: {
        dataTable: { rows: [], argumentIndex: tableIndex },
        docString: { content: "", argumentIndex: docStringIndex },
      },
    })[0];
  expect(both(0, 1)).toMatch(/\(dataTable, docString\) => \{\n/);
  expect(both(1, 0)).toMatch(/\(docString, dataTable\) => \{\n/);
  expect(both()).toMatch(/\(dataTable, docString\) => \{\n/);
});

test("a parameter type named `world`: its parameters named as cucumber names them (a name says nothing of how the code is called)", () => {
  expect(
    snippetsOf({ text: "on mars with mars" }, { world: /earth|mars/ })[0],
  ).toMatch(/^Given\('on \{world\} with \{world\}', \(world, world2\) => \{\n/);
});

test("in @lotun/vitest-cucumber's syntax: double quotes, `{ world, scenario }` first, the plugin's body", () => {
  expect(
    snippetsOf(
      { text: 'I pay with "card"', type: PickleStepType.ACTION },
      {},
      "@lotun/vitest-cucumber",
    ),
  ).toEqual([
    [
      'When("I pay with {string}", ({ world, scenario }, string) => {',
      "  // Write code here that turns the phrase above into concrete actions",
      "  return scenario.pending();",
      "});",
    ].join("\n"),
  ]);
  expect(
    snippetsOf({ text: 'it\'s "paid"' }, {}, "@lotun/vitest-cucumber")[0],
  ).toMatch(
    /^Given\("it's \{string\}", \(\{ world, scenario \}, string\) => \{\n/,
  );
});

test("in @lotun/vitest-cucumber's syntax: a step with a data table or doc string has `step` destructured too, an argument named as one of them is given `1`", () => {
  expect(
    snippetsOf(
      { text: "I add 2 items", argument: { dataTable: { rows: [] } } },
      {},
      "@lotun/vitest-cucumber",
    )[0],
  ).toMatch(
    /^Given\("I add \{int\} items", \(\{ world, scenario, step \}, int\) => \{\n/,
  );
  expect(
    snippetsOf(
      { text: "a note", argument: { docString: { content: "" } } },
      {},
      "@lotun/vitest-cucumber",
    )[0],
  ).toMatch(/^Given\("a note", \(\{ world, scenario, step \}\) => \{\n/);
  expect(
    snippetsOf(
      { text: "on mars" },
      { world: /earth|mars/ },
      "@lotun/vitest-cucumber",
    )[0],
  ).toMatch(
    /^Given\("on \{world\}", \(\{ world, scenario \}, world1\) => \{\n/,
  );
});
