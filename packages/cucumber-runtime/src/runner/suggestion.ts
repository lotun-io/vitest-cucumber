// An undefined step's suggestion, as cucumber's runtime makes it (a port of 13.3.0's
// `lib/runtime/make_suggestion.ts`, with its `StepDefinitionSnippetBuilder` and
// `JavaScriptSnippetSyntax`, `lib/formatter/step_definition_snippet_builder/`): a snippet for each
// expression the support code's parameter types allow (its library's, `./supportCodeLibrary.ts`:
// cucumber-expressions' `CucumberExpressionGenerator`),
// named by the step's keyword type, in cucumber's default interface (synchronous: the plugin has no
// snippet options). Its function an arrow function, as the docs write a step, where cucumber's is a
// `function` (the user's call, 2026-11-25; the compatibility kit compares cucumber's as one). In
// `@lotun/vitest-cucumber`'s syntax (`"@lotun/vitest-cucumber"`, a host's choice: the user's call, 2026-12-01), a
// step as its API calls it: double quotes, the World first, then the expression's arguments, then
// the step's data table or doc string as `{ dataTable }`, `{ docString }`. Anywhere.
import type {
  CucumberExpressionGenerator,
  GeneratedExpression,
} from "@cucumber/cucumber-expressions";
import type { PickleStep, Suggestion } from "@cucumber/messages";
import type { Convention } from "../types/supportCode.ts";

const comment =
  "Write code here that turns the phrase above into concrete actions";

/** The step's function name, by its keyword's type (cucumber's `KeywordType`). */
const functionNameOf = ({ type }: PickleStep) =>
  type === "Action" ? "When" : type === "Outcome" ? "Then" : "Given";

/** Doubles backslashes and escapes `quote`: the expression in a JavaScript string. */
const escaped = ({ source }: GeneratedExpression, quote: string) =>
  source.replace(/\\/g, "\\\\").replaceAll(quote, `\\${quote}`);

/**
 * A snippet's code (cucumber's `JavaScriptSnippetSyntax.build`, synchronous), its function an arrow
 * function.
 */
const snippetOf = (
  functionName: string,
  generatedExpression: GeneratedExpression,
  pickleStep: PickleStep,
) => {
  const parameterNames = [
    ...generatedExpression.parameterNames,
    ...(pickleStep.argument?.dataTable ? ["dataTable"] : []),
    ...(pickleStep.argument?.docString ? ["docString"] : []),
  ];
  return (
    `${functionName}('${escaped(generatedExpression, "'")}', (${parameterNames.join(", ")}) => {\n` +
    `  // ${comment}\n  return 'pending';\n});`
  );
};

/**
 * A snippet's code in `@lotun/vitest-cucumber`'s syntax: the World first (an argument named `world`
 * named `world1`), its data table or doc string destructured last.
 */
const lotunSnippetOf = (
  functionName: string,
  generatedExpression: GeneratedExpression,
  pickleStep: PickleStep,
) => {
  const stepData = [
    ...(pickleStep.argument?.dataTable ? ["dataTable"] : []),
    ...(pickleStep.argument?.docString ? ["docString"] : []),
  ];
  const parameterNames = [
    "world",
    ...generatedExpression.parameterNames.map((name) =>
      name === "world" ? "world1" : name,
    ),
    ...(stepData.length > 0 ? [`{ ${stepData.join(", ")} }`] : []),
  ];
  return (
    `${functionName}("${escaped(generatedExpression, '"')}", (${parameterNames.join(", ")}) => {\n` +
    `  // ${comment}\n  return "pending";\n});`
  );
};

export const makeSuggestion = ({
  newId,
  generator,
  pickleStep,
  syntax = "@cucumber/cucumber",
}: {
  newId: () => string;
  generator: CucumberExpressionGenerator;
  pickleStep: PickleStep;
  /** The snippets' syntax: cucumber's, or `@lotun/vitest-cucumber`'s. */
  syntax?: Convention;
}): Suggestion => {
  const functionName = functionNameOf(pickleStep);
  const build =
    syntax === "@lotun/vitest-cucumber" ? lotunSnippetOf : snippetOf;
  return {
    id: newId(),
    pickleStepId: pickleStep.id,
    snippets: generator
      .generateExpressions(pickleStep.text)
      .map((generated) => ({
        code: build(functionName, generated, pickleStep),
        language: "javascript",
      })),
  };
};
