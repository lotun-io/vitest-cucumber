// Cucumber's support code builder (`@cucumber/core` 0.10.0's `SupportCodeBuilderImpl`), ported: core's
// own (`buildSupportCode`) throws, as it builds, the bare error of a definition cucumber refuses (a
// parameter type, a step's expression, a test case hook's tags), which says nothing of which one.
// Here each definition is built in its own `try`: a `DefinitionError`, with the `sourceReference`
// the definition was given (the same object) and cucumber's error as its cause, which
// `./supportCode.ts` makes the plugin's error at its call. Otherwise core's: definitions registered
// in order (an id and an order each), built as `build()` is called (parameter types first, then the
// steps, a step whose parameter type is undefined left out and noted, then the hooks), into its
// library (`./supportCodeLibrary.ts`). Its two test case hook builds are one here. And its registry
// has a host's own parameter types beside cucumber's built-in ones (`./parameterTypes.ts`).
// Anywhere.
import type {
  DefinedParameterType,
  DefinedStep,
  DefinedTestCaseHook,
  DefinedTestRunHook,
  NewParameterType,
  NewStep,
  NewTestCaseHook,
  NewTestRunHook,
  SupportCodeBuilder,
  SupportCodeOptions,
  UndefinedParameterType,
} from "@cucumber/core";
import {
  CucumberExpression,
  ParameterType,
  RegularExpression,
} from "@cucumber/cucumber-expressions";
import {
  HookType,
  type SourceReference,
  StepDefinitionPatternType,
} from "@cucumber/messages";
import { parse } from "@cucumber/tag-expressions";
import type { HostParameterType } from "../../types/runtimeEnvironment.ts";
import type { TagCompiler } from "../../types/supportCode.ts";
import { IdGenerator } from "../../utils/idGenerator.ts";
import { createParameterTypeRegistry } from "./parameterTypes.ts";
import { createSupportCodeLibrary } from "./supportCodeLibrary.ts";

type Registered<T> = { id: string; order: number } & T;

/** A test case hook as core takes one, and the port's one addition: its tags' compiler. */
export type TestCaseHookOptions = NewTestCaseHook & {
  /** Compiles its `tags` (default: cucumber's `parse`). */
  compileTags?: TagCompiler;
};

/** A definition cucumber refuses as the support code is built: its `sourceReference`, its error the cause. */
export class DefinitionError extends Error {
  readonly sourceReference: SourceReference;

  constructor(sourceReference: SourceReference, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
    this.name = "DefinitionError";
    this.sourceReference = sourceReference;
  }
}

/** `build`'s result: the definition's, at `sourceReference`; its error a `DefinitionError`. */
const definitionAt = <T>(sourceReference: SourceReference, build: () => T) => {
  try {
    return build();
  } catch (error) {
    throw new DefinitionError(sourceReference, error);
  }
};

/** Whether `error` is cucumber-expressions' for an undefined parameter type (its class isn't exported). */
const isUndefinedParameterType = (
  error: unknown,
): error is { undefinedParameterTypeName: string } =>
  typeof error === "object" &&
  error !== null &&
  "undefinedParameterTypeName" in error &&
  typeof error.undefinedParameterTypeName === "string";

/** A step's pattern, as its message has it. */
const patternSource = (pattern: string | RegExp) =>
  pattern instanceof RegExp
    ? pattern.flags
      ? pattern.toString()
      : pattern.source
    : pattern;

/** Core's options (`newId`, each definition's id; default: random UUIDs, as core's), and the host's. */
export type SupportCodeBuilderOptions = SupportCodeOptions & {
  /** The host's own parameter types, built in (`./parameterTypes.ts`). Default: none. */
  parameterTypes?: readonly HostParameterType[];
};

/** Core's `buildSupportCode`: a builder of support code, with core's `options` and the host's. */
export const createSupportCodeBuilder = (
  options: SupportCodeBuilderOptions = {},
): SupportCodeBuilder => {
  const newId = options.newId ?? IdGenerator.uuid();
  const parameterTypeRegistry = createParameterTypeRegistry(
    options.parameterTypes,
  );
  const undefinedParameterTypes = new Map<string, Set<string>>();
  const parameterTypes: Registered<NewParameterType>[] = [];
  const steps: Registered<NewStep>[] = [];
  const beforeHooks: Registered<TestCaseHookOptions>[] = [];
  const afterHooks: Registered<TestCaseHookOptions>[] = [];
  const beforeAllHooks: Registered<NewTestRunHook>[] = [];
  const afterAllHooks: Registered<NewTestRunHook>[] = [];
  let sequence = 0;

  const register = <T>(registered: Registered<T>[], options: T) => {
    registered.push({ id: newId(), order: sequence++, ...options });
  };

  const buildParameterTypes = (): DefinedParameterType[] =>
    parameterTypes.map((registered) =>
      definitionAt(registered.sourceReference, () => {
        const parameterType = new ParameterType(
          registered.name,
          registered.regexp,
          null,
          registered.transformer,
          registered.useForSnippets ?? true,
          registered.preferForRegexpMatch ?? false,
        );
        parameterTypeRegistry.defineParameterType(parameterType);
        return {
          id: registered.id,
          order: registered.order,
          name: registered.name,
          regularExpressions: [...parameterType.regexpStrings],
          preferForRegularExpressionMatch:
            parameterType.preferForRegexpMatch ?? false,
          useForSnippets: parameterType.useForSnippets ?? true,
          sourceReference: registered.sourceReference,
          toMessage() {
            return {
              id: this.id,
              name: this.name,
              regularExpressions: this.regularExpressions,
              preferForRegularExpressionMatch:
                this.preferForRegularExpressionMatch,
              useForSnippets: this.useForSnippets,
              sourceReference: this.sourceReference,
            };
          },
        };
      }),
    );

  /** A cucumber expression compiled, or none if it uses an undefined parameter type (noted). */
  const compileCucumberExpression = (text: string) => {
    try {
      return new CucumberExpression(text, parameterTypeRegistry);
    } catch (error) {
      if (!isUndefinedParameterType(error)) {
        throw error;
      }
      const name = error.undefinedParameterTypeName;
      const expressions = undefinedParameterTypes.get(name) ?? new Set();
      undefinedParameterTypes.set(name, expressions.add(text));
      return undefined;
    }
  };

  const compileExpression = (pattern: string | RegExp) =>
    typeof pattern === "string"
      ? compileCucumberExpression(pattern)
      : new RegularExpression(pattern, parameterTypeRegistry);

  const buildSteps = (): DefinedStep[] =>
    steps.flatMap(({ id, order, pattern, fn, sourceReference }) => {
      const compiled = definitionAt(sourceReference, () =>
        compileExpression(pattern),
      );
      if (!compiled) {
        return [];
      }
      const source = patternSource(pattern);
      const step: DefinedStep = {
        id,
        order,
        expression: { raw: pattern, compiled },
        fn,
        sourceReference,
        toMessage() {
          return {
            id,
            pattern: {
              type:
                this.expression.compiled instanceof CucumberExpression
                  ? StepDefinitionPatternType.CUCUMBER_EXPRESSION
                  : StepDefinitionPatternType.REGULAR_EXPRESSION,
              source,
            },
            sourceReference,
          };
        },
      };
      return [step];
    });

  const buildUndefinedParameterTypes = (): UndefinedParameterType[] =>
    [...undefinedParameterTypes.entries()].flatMap(([name, expressions]) =>
      [...expressions].map((expression) => ({ name, expression })),
    );

  const buildTestCaseHooks = (
    registered: readonly Registered<TestCaseHookOptions>[],
    type: HookType,
  ): DefinedTestCaseHook[] =>
    registered.map(
      ({
        id,
        order,
        name,
        tags,
        fn,
        sourceReference,
        compileTags = parse,
      }) => ({
        id,
        order,
        name,
        tags: tags
          ? {
              raw: tags,
              compiled: definitionAt(sourceReference, () => compileTags(tags)),
            }
          : undefined,
        fn,
        sourceReference,
        toMessage() {
          return {
            id,
            type,
            name,
            tagExpression: this.tags?.raw,
            sourceReference,
          };
        },
      }),
    );

  const buildTestRunHooks = (
    registered: readonly Registered<NewTestRunHook>[],
    type: HookType,
  ): DefinedTestRunHook[] =>
    registered.map(({ id, order, name, fn, sourceReference }) => ({
      id,
      order,
      name,
      fn,
      sourceReference,
      toMessage() {
        return { id, type, name, sourceReference };
      },
    }));

  const builder: SupportCodeBuilder = {
    parameterType: (options) => {
      register(parameterTypes, options);
      return builder;
    },
    beforeHook: (options: TestCaseHookOptions) => {
      register(beforeHooks, options);
      return builder;
    },
    afterHook: (options: TestCaseHookOptions) => {
      register(afterHooks, options);
      return builder;
    },
    step: (options) => {
      register(steps, options);
      return builder;
    },
    beforeAllHook: (options) => {
      register(beforeAllHooks, options);
      return builder;
    },
    afterAllHook: (options) => {
      register(afterAllHooks, options);
      return builder;
    },
    // In core's order: the parameter types before the steps compiled with them.
    build: () => {
      const definedParameterTypes = buildParameterTypes();
      const definedSteps = buildSteps();
      return createSupportCodeLibrary({
        parameterTypeRegistry,
        parameterTypes: definedParameterTypes,
        steps: definedSteps,
        undefinedParameterTypes: buildUndefinedParameterTypes(),
        beforeHooks: buildTestCaseHooks(beforeHooks, HookType.BEFORE_TEST_CASE),
        afterHooks: buildTestCaseHooks(afterHooks, HookType.AFTER_TEST_CASE),
        beforeAllHooks: buildTestRunHooks(
          beforeAllHooks,
          HookType.BEFORE_TEST_RUN,
        ),
        afterAllHooks: buildTestRunHooks(
          afterAllHooks,
          HookType.AFTER_TEST_RUN,
        ),
      });
    },
  };
  return builder;
};
