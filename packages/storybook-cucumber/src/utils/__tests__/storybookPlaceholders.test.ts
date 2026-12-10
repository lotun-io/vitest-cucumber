import { builtInParameterType } from "@lotun/vitest-cucumber/internal/platform";
import { expect, test } from "vitest";
import {
  hasStorybookPlaceholder,
  parameterNamesOf,
  storybookParameterTypes,
} from "../storybookPlaceholders.ts";

test("parameters as cucumber reads them: an escaped brace is text, an escaped backslash isn't an escape", () => {
  expect(
    parameterNamesOf("the {storybook:story} story with {int} items"),
  ).toEqual(["storybook:story", "int"]);
  expect(parameterNamesOf(String.raw`the \{storybook:story} story`)).toEqual(
    [],
  );
  expect(parameterNamesOf(String.raw`a \\{storybook:story} b`)).toEqual([
    "storybook:story",
  ]);
  expect(parameterNamesOf("{} and {word}")).toEqual(["", "word"]);
});

test("a Storybook placeholder, a parameter, escaped text not; in Storybook's hosts an alias of cucumber's {string}", () => {
  expect(hasStorybookPlaceholder("the {storybook:story} story")).toBe(true);
  expect(
    hasStorybookPlaceholder(String.raw`the \{storybook:story} story`),
  ).toBe(false);
  expect(
    storybookParameterTypes.map(({ name, regexp, useForSnippets }) => ({
      name,
      regexp,
      useForSnippets,
    })),
  ).toEqual(
    [
      "storybook:story",
      "storybook:storyUnmounted",
      "storybook:storiesFile",
    ].map((name) => ({
      name,
      regexp: builtInParameterType("string").regexp,
      useForSnippets: false,
    })),
  );
});
