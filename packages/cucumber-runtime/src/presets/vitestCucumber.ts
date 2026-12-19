// `"@lotun/vitest-cucumber"`'s preset (`Preset`, `./presets.ts`): its convention's rules
// (`ConventionRules`), a call made as the plugin's API takes it, and the settings a run in the
// plugin's style starts with. A definition's call read as the API types it, and nothing else looked
// at: a step's `(pattern, code)`, a scenario's or step's hook's `(code)` or `({ tags }, code)`, a
// run hook's `(code)` (no own `timeout`: Vitest's are the only ones; no hook `name`: a hook is told
// by its place); each checked with cucumber's messages for what it reads; a parameter type's on
// cucumber's reading (`./cucumberArguments.ts`). No `this`, the World the code's first argument (a
// BeforeAll or AfterAll hook's: the run's context), no arity check and no callback form (a promise
// awaited); a step's `{ dataTable, docString }` always its last argument (its data table the
// runtime's `DataTable`, its doc string a `DocString`, `../types/docString.ts`: the text and its
// media type); a parameter type's transformer given the World first;
// `setDefinitionFunctionWrapper`'s wrapper never applied; `tags` Vitest's tag expressions
// (`./vitestTagExpression.ts`); a snippet a step as the plugin's API calls it; of the settings
// calls, `makeWorld` and `makeContext` taken (`defineSupport`'s makers), cucumber's
// three refused (`./settingsArguments.ts`). Its settings: no World, no context, no default timeout
// (the host's: Vitest's), every scenario assignable, no coordinator. Made afresh each call: the
// caller's own. Anywhere.
import type { GeneratedExpression } from "@cucumber/cucumber-expressions";
import type { PickleStep } from "@cucumber/messages";
import { DataTable } from "../cucumber/dataTable.ts";
import { escapedSource, snippetComment } from "../runner/suggestion.ts";
import type {
  Preset,
  RunHookArguments,
  StepArguments,
  StepHookArguments,
} from "../types/convention.ts";
import type { DocString } from "../types/docString.ts";
import type { Code } from "../types/supportCode.ts";
import { runtimeUserError } from "../utils/errors.ts";
import { parameterTypeArguments } from "./cucumberArguments.ts";
import {
  makeContextArguments,
  makeWorldArguments,
  unsupported,
} from "./settingsArguments.ts";
import { parseVitestTagExpression } from "./vitestTagExpression.ts";

/** `code`, if it's a function (the call's `argument` argument), else the user's error. */
const codeOf = (method: string, argument: string, code: unknown) => {
  if (typeof code !== "function") {
    throw runtimeUserError(
      `${method}'s ${argument} argument should be its code (a function)`,
    );
  }
  return code as Code;
};

/** A step's `(pattern, code)`. */
const stepOf = (method: string, [pattern, code]: unknown[]): StepArguments => {
  if (!(pattern instanceof RegExp) && typeof pattern !== "string") {
    throw runtimeUserError(
      `${method}'s first argument should be its expression (a string or a regular expression)`,
    );
  }
  return {
    pattern,
    code: codeOf(method, "second", code),
    timeout: undefined,
    wrapperOptions: undefined,
  };
};

/** A scenario's or step's hook's `(code)` or `({ tags }, code)`: its `tags` alone read. */
const hookOf = (method: string, args: unknown[]): StepHookArguments => {
  const [first, second] = args;
  if (typeof first === "function") {
    return { code: first as Code, timeout: undefined, tags: undefined };
  }
  if (typeof first !== "object" || first === null) {
    throw runtimeUserError(
      `${method}'s first argument should be its options (an object) or its code (a function)`,
    );
  }
  const { tags } = first as { tags?: unknown };
  if (tags != null && typeof tags !== "string") {
    throw runtimeUserError(
      `${method}'s tags option should be a tag expression (a string)`,
    );
  }
  return {
    code: codeOf(method, "second", second),
    timeout: undefined,
    tags: tags ?? undefined,
  };
};

/** A run hook's `(code)`, on each worker's run. */
const runHookOf = (method: string, [code]: unknown[]): RunHookArguments => ({
  code: codeOf(method, "first", code),
  timeout: undefined,
  name: undefined,
  on: "WORKER",
});

/**
 * A snippet's code: double quotes, the World first (an argument named `world` named `world1`), its
 * data table or doc string destructured last.
 */
const makeSnippet = (
  functionName: string,
  expression: GeneratedExpression,
  pickleStep: PickleStep,
) => {
  const stepData = [
    ...(pickleStep.argument?.dataTable ? ["dataTable"] : []),
    ...(pickleStep.argument?.docString ? ["docString"] : []),
  ];
  const parameterNames = [
    "world",
    ...expression.parameterNames.map((name) =>
      name === "world" ? "world1" : name,
    ),
    ...(stepData.length > 0 ? [`{ ${stepData.join(", ")} }`] : []),
  ];
  return (
    `${functionName}("${escapedSource(expression, '"')}", (${parameterNames.join(", ")}) => {\n` +
    `  // ${snippetComment}\n  return "pending";\n});`
  );
};

export const vitestCucumberPreset = (): Preset => ({
  convention: {
    parseArguments: {
      step: stepOf,
      scenarioHook: (method, args) => ({
        ...hookOf(method, args),
        name: undefined,
      }),
      stepHook: hookOf,
      runHook: runHookOf,
      parameterType: (method, args) => {
        const parsed = parameterTypeArguments(method, args);
        // Anything but a function as it is: core refuses it at the call.
        if (typeof parsed.transformer !== "function") {
          return parsed;
        }
        const code = parsed.transformer as Code;
        return {
          ...parsed,
          // Called as cucumber calls it (`this` the World, then the match's groups).
          transformer: function (this: unknown, ...match: string[]) {
            return code.call(undefined, this, ...match);
          },
        };
      },
      makeWorld: makeWorldArguments,
      makeContext: makeContextArguments,
      // The host's timeouts (Vitest's); Vitest schedules its tests.
      defaultTimeouts: unsupported,
      parallelCanAssign: unsupported,
    },
    wrapped: false,
    compileTags: parseVitestTagExpression,
    call: (_code, { parameters }, world) => ({
      args: [world, ...parameters],
      thisArg: undefined,
    }),
    runHookCall: (context) => ({ args: [context], thisArg: undefined }),
    // Its keys in the step's own order (Gherkin's), the missing ones after, each `undefined`.
    stepData: (stepArguments) => {
      const data: { dataTable?: unknown; docString?: DocString } = {};
      for (const argument of stepArguments) {
        if ("rows" in argument) {
          data.dataTable = new DataTable(argument);
        } else {
          data.docString = {
            content: argument.content,
            mediaType:
              argument.mediaType === "" ? undefined : argument.mediaType,
          };
        }
      }
      data.dataTable ??= undefined;
      data.docString ??= undefined;
      return [data];
    },
    callback: false,
  },
  // No World, no context, no default timeout (the host's: Vitest's), every scenario assignable
  // (Vitest schedules its tests), no coordinator (a `"COORDINATOR"` run hook refused at its call).
  settings: {
    defaultTimeouts: { test: -1, hook: -1 },
    parallelCanAssign: () => true,
    makeSnippet,
    coordinator: false,
  },
});
