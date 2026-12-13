// `"@lotun/vitest-cucumber"`'s rules (`ConventionRules`): a call made as the plugin's API takes
// it. Its arguments are in cucumber's positions, so read and checked on cucumber's reading
// (`./cucumberArguments.ts`), with its own rules: a timeout of `0` is none (Vitest's
// `testTimeout: 0`); no `this`, the World the code's first argument (a BeforeAll or AfterAll
// hook's: the run's context), no arity check and no callback form (a promise awaited); a step's
// `{ dataTable, docString }` always its last argument (its doc string a `DocString`,
// `../types/docString.ts`: the text and its media type); a parameter type's transformer given the
// World first; `setDefinitionFunctionWrapper`'s wrapper never applied; `tags` Vitest's tag
// expressions (`./vitestTagExpression.ts`); a snippet a step as the plugin's API calls it; of the
// settings calls, `makeWorld` and `makeContext` taken (`defineSupport`'s `world` and `context`),
// cucumber's three refused (`./settingsArguments.ts`). Anywhere.
import type { GeneratedExpression } from "@cucumber/cucumber-expressions";
import type { PickleStep } from "@cucumber/messages";
import { escapedSource, snippetComment } from "../runner/suggestion.ts";
import type { ConventionRules } from "../types/convention.ts";
import type { DocString } from "../types/docString.ts";
import type { Code } from "../types/supportCode.ts";
import {
  parameterTypeArguments,
  runHookArguments,
  scenarioHookArguments,
  stepArguments,
  stepHookArguments,
} from "./cucumberArguments.ts";
import {
  makeContextArguments,
  makeWorldArguments,
  unsupported,
} from "./settingsArguments.ts";
import { parseVitestTagExpression } from "./vitestTagExpression.ts";

/** What a call's arguments say, its own timeout of `0` none (written as the runner reads none). */
const zeroIsNone = <T extends { timeout: number | undefined }>(parsed: T): T =>
  parsed.timeout === 0 ? { ...parsed, timeout: -1 } : parsed;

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

export const vitestCucumberRules: ConventionRules = {
  parseArguments: {
    step: (method, args) => zeroIsNone(stepArguments(method, args)),
    scenarioHook: (method, args) =>
      zeroIsNone(scenarioHookArguments(method, args)),
    stepHook: (method, args) => zeroIsNone(stepHookArguments(method, args)),
    runHook: (method, args) => zeroIsNone(runHookArguments(method, args)),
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
  stepData: (stepArguments, Table) => {
    const data: { dataTable?: unknown; docString?: DocString } = {};
    for (const argument of stepArguments) {
      if ("rows" in argument) {
        data.dataTable = new Table(argument);
      } else {
        data.docString = {
          content: argument.content,
          mediaType: argument.mediaType === "" ? undefined : argument.mediaType,
        };
      }
    }
    data.dataTable ??= undefined;
    data.docString ??= undefined;
    return [data];
  },
  callback: false,
  // No World, no context, no default timeout (the host's: Vitest's), no coordinator (a
  // `"COORDINATOR"` run hook refused at its call).
  settings: { makeSnippet, coordinator: false },
};
