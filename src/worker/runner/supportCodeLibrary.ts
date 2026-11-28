// Cucumber's support code library (`@cucumber/core` 0.10.0's `SupportCodeLibraryImpl`), ported: core
// makes its own only inside its builder and doesn't export it, so the plugin's builder
// (`./supportCodeBuilder.ts`) makes this one. Core's own lookups, as written there: a step matched by
// each definition's compiled expression, a test case hook selected by its tags, the envelopes in
// definition order, then the undefined parameter types. Its parts are given by name (core's
// constructor takes them in order). Page-safe.
import type {
  DefinedParameterType,
  DefinedStep,
  DefinedTestCaseHook,
  DefinedTestRunHook,
  MatchedStep,
  SupportCodeLibrary,
  UndefinedParameterType,
} from "@cucumber/core";
import {
  CucumberExpressionGenerator,
  type ParameterTypeRegistry,
} from "@cucumber/cucumber-expressions";
import type { Envelope } from "@cucumber/messages";

/** What a library holds: the registry its steps were compiled with, and each kind of definition. */
export interface SupportCodeLibraryParts {
  parameterTypeRegistry: ParameterTypeRegistry;
  parameterTypes: readonly DefinedParameterType[];
  steps: readonly DefinedStep[];
  undefinedParameterTypes: readonly UndefinedParameterType[];
  beforeHooks: readonly DefinedTestCaseHook[];
  afterHooks: readonly DefinedTestCaseHook[];
  beforeAllHooks: readonly DefinedTestRunHook[];
  afterAllHooks: readonly DefinedTestRunHook[];
}

/** An envelope and its definition's order. */
interface OrderedEnvelope {
  order: number;
  envelope: Envelope;
}

/** The test case hooks of `hooks` that `tags` select (a hook without tags: every one). */
const hooksBy = (
  hooks: readonly DefinedTestCaseHook[],
  tags: readonly string[],
) => {
  const values = [...tags];
  return hooks.filter((def) =>
    def.tags ? def.tags.compiled.evaluate(values) : true,
  );
};

/** The library of `parts`, as core's. */
export const createSupportCodeLibrary = ({
  parameterTypeRegistry,
  parameterTypes,
  steps,
  undefinedParameterTypes,
  beforeHooks,
  afterHooks,
  beforeAllHooks,
  afterAllHooks,
}: SupportCodeLibraryParts): SupportCodeLibrary => ({
  findAllStepsBy: (text) => {
    const results: MatchedStep[] = [];
    for (const def of steps) {
      const args = def.expression.compiled.match(text);
      if (args) {
        results.push({ def, args });
      }
    }
    return results;
  },
  getExpressionGenerator: () =>
    new CucumberExpressionGenerator(() => parameterTypeRegistry.parameterTypes),
  findAllBeforeHooksBy: (tags) => hooksBy(beforeHooks, tags),
  findAllAfterHooksBy: (tags) => hooksBy(afterHooks, tags),
  getAllSources: () => [
    ...parameterTypes.map((pt) => pt.sourceReference),
    ...steps.map((step) => step.sourceReference),
    ...beforeHooks.map((hook) => hook.sourceReference),
    ...afterHooks.map((hook) => hook.sourceReference),
    ...beforeAllHooks.map((hook) => hook.sourceReference),
    ...afterAllHooks.map((hook) => hook.sourceReference),
  ],
  getAllBeforeAllHooks: () => [...beforeAllHooks],
  getAllAfterAllHooks: () => [...afterAllHooks],
  toEnvelopes: () => {
    const definedThings: OrderedEnvelope[] = [
      ...parameterTypes.map((definedParameterType) => ({
        order: definedParameterType.order,
        envelope: { parameterType: definedParameterType.toMessage() },
      })),
      ...steps.map((definedStep) => ({
        order: definedStep.order,
        envelope: { stepDefinition: definedStep.toMessage() },
      })),
      ...[
        ...beforeHooks,
        ...afterHooks,
        ...beforeAllHooks,
        ...afterAllHooks,
      ].map((definedHook) => ({
        order: definedHook.order,
        envelope: { hook: definedHook.toMessage() },
      })),
    ];
    return [
      ...definedThings
        .toSorted((a, b) => a.order - b.order)
        .map(({ envelope }) => envelope),
      ...undefinedParameterTypes.map((undefinedParameterType) => ({
        undefinedParameterType,
      })),
    ];
  },
});
