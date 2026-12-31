// An undefined step's suggestion, as cucumber's runtime makes it (a port of 13.3.0's
// `lib/runtime/make_suggestion.ts`, with its `StepDefinitionSnippetBuilder` and
// `JavaScriptSnippetSyntax`, `lib/formatter/step_definition_snippet_builder/`): a snippet for each
// expression the support code's parameter types allow (its library's, `../support/supportCodeLibrary.ts`:
// cucumber-expressions' `CucumberExpressionGenerator`), named by the step's keyword type, in
// cucumber's default interface (synchronous: the runtime has no snippet options). Its function an
// arrow function, as the docs write a step, where cucumber's is a `function` (the compatibility
// kit compares cucumber's as one). A snippet's code is the run's settings'
// (`Settings["makeSnippet"]`, `createRuntime`'s `settings`: a preset's, `../presets/`): cucumber's
// here, `cucumberSnippet`. Anywhere.
import type {
  CucumberExpressionGenerator,
  GeneratedExpression,
} from "@cucumber/cucumber-expressions";
import type { PickleStep, Suggestion } from "@cucumber/messages";
import type { MakeSnippet } from "../../types/convention.ts";

export const snippetComment =
  "Write code here that turns the phrase above into concrete actions";

/** The step's function name, by its keyword's type (cucumber's `KeywordType`). */
const functionNameOf = ({ type }: PickleStep) =>
  type === "Action" ? "When" : type === "Outcome" ? "Then" : "Given";

/** Doubles backslashes and escapes `quote`: the expression in a JavaScript string. */
export const escapedSource = ({ source }: GeneratedExpression, quote: string) =>
  source.replace(/\\/g, "\\\\").replaceAll(quote, `\\${quote}`);

/**
 * A step's data table and doc string by name, in the order the feature file has them: cucumber's
 * `parseStepArguments` (`lib/step_arguments.ts`), the table first where a message has no index.
 */
const dataNamesOf = ({ argument }: PickleStep) => {
  const indexOf = (data: { argumentIndex?: number } | undefined) =>
    data?.argumentIndex ?? Number.MAX_SAFE_INTEGER;
  return (["dataTable", "docString"] as const)
    .filter((name) => argument?.[name])
    .sort((a, b) => indexOf(argument?.[a]) - indexOf(argument?.[b]));
};

/**
 * Cucumber's snippet's code (its `JavaScriptSnippetSyntax.build`, synchronous), its function an
 * arrow function.
 */
export const cucumberSnippet = (
  functionName: string,
  generatedExpression: GeneratedExpression,
  pickleStep: PickleStep,
) => {
  const parameterNames = [
    ...generatedExpression.parameterNames,
    ...dataNamesOf(pickleStep),
  ];
  return (
    `${functionName}('${escapedSource(generatedExpression, "'")}', (${parameterNames.join(", ")}) => {\n` +
    `  // ${snippetComment}\n  return 'pending';\n});`
  );
};

export const makeSuggestion = ({
  newId,
  generator,
  pickleStep,
  makeSnippet,
}: {
  newId: () => string;
  generator: CucumberExpressionGenerator;
  pickleStep: PickleStep;
  /** A snippet's code, in a convention's syntax. */
  makeSnippet: MakeSnippet;
}): Suggestion => {
  const functionName = functionNameOf(pickleStep);
  return {
    id: newId(),
    pickleStepId: pickleStep.id,
    snippets: generator
      .generateExpressions(pickleStep.text)
      .map((generated) => ({
        code: makeSnippet(functionName, generated, pickleStep),
        language: "javascript",
      })),
  };
};
