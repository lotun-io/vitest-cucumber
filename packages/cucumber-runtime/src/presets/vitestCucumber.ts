// `"@lotun/vitest-cucumber"`'s preset (`./presets.ts`): the plugin's convention, and the settings a
// run in its style starts with. Made afresh each call: the caller's own.
//
// Its convention:
// - A step is `(pattern, code)` or `(pattern, { timeout }, code)`, a hook `(code)` or
//   `({ tags, timeout }, code)`, a run hook `(code)` or `({ timeout }, code)`: nothing else is looked
//   at (no hook `name`: its place tells it), what's read is checked as cucumber checks it. A
//   parameter type is cucumber's reading (`./cucumberArguments.ts`) and its transformer's `timeout`.
// - A `timeout` is milliseconds, `0` no limit of its own; a tag's name is refused here, the host's to
//   know (its own `timeoutOf`).
// - Code gets one object first, no `this`: a step `{ world, scenario, step, signal }`, then its
//   expression's arguments; a hook the same without `step`, but for a BeforeStep or AfterStep hook,
//   and with `result`, how it ended, for an After (its scenario) or AfterStep hook (its step);
//   a run hook `{ context, signal }`; a transformer `{ world, signal }`, then its match. `world` and
//   `context` are its builder's.
// - `scenario` is cucumber's data of the scenario, `{ pickle, gherkinDocument }`, with `skip` and
//   `pending`, which end it (what code returns says nothing); `step` is the step's,
//   `{ pickle, dataTable, docString }`: the table is the runtime's `DataTable`, the doc string a
//   `DocString`. `result` is `{ status, errors }`, its errors always Errors. Of cucumber's hook
//   parameter that leaves out its messages' ids, `willBeRetried`, and what its result has for its
//   reports (one error's text, a duration that isn't the scenario's).
// - No arity check, no callback, no definition function wrapper; `tags` are Vitest's tag expressions
//   (`./vitestTagExpression.ts`).
// - `makeWorld` and `makeContext` (a builder's makers) are taken, cucumber's three settings calls
//   refused (`./settingsArguments.ts`).
//
// Its settings: no World, no context, no limit (the host's: Vitest's), each group of hooks stopped at
// its first failure (as Vitest's), every scenario assignable, no coordinator. Anywhere.
import type { GeneratedExpression } from "@cucumber/cucumber-expressions";
import type { PickleStep } from "@cucumber/messages";
import { DataTable } from "../cucumber/dataTable.ts";
import {
  escapedSource,
  snippetComment,
} from "../runner/scenario/suggestion.ts";
import type {
  InvocationStep,
  Preset,
  RunHookArguments,
  StepArguments,
  StepHookArguments,
} from "../types/convention.ts";
import type { DocString } from "../types/docString.ts";
import type { Code } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { ownTimeout } from "../utils/ownTimeout.ts";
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
    throw new RuntimeError(
      `${method}'s ${argument} argument should be its code (a function)`,
      { kind: "user" },
    );
  }
  return code as Code;
};

/** A step's `(pattern, code)` or `(pattern, { timeout }, code)`. */
const stepOf = (method: string, args: unknown[]): StepArguments => {
  const [pattern, second, third] = args;
  if (!(pattern instanceof RegExp) && typeof pattern !== "string") {
    throw new RuntimeError(
      `${method}'s first argument should be its expression (a string or a regular expression)`,
      { kind: "user" },
    );
  }
  if (typeof second === "function") {
    return {
      pattern,
      code: second as Code,
      timeout: undefined,
      wrapperOptions: undefined,
    };
  }
  if (typeof second !== "object" || second === null) {
    throw new RuntimeError(
      `${method}'s second argument should be its options (an object) or its code (a function)`,
      { kind: "user" },
    );
  }
  return {
    pattern,
    code: codeOf(method, "third", third),
    timeout: ownTimeout(method, second),
    wrapperOptions: undefined,
  };
};

/** A hook's `(code)` or `(options, code)`: its options (none: empty), its code. */
const optionsAndCode = (method: string, [first, second]: unknown[]) => {
  if (typeof first === "function") {
    return { options: {}, code: first as Code };
  }
  if (typeof first !== "object" || first === null) {
    throw new RuntimeError(
      `${method}'s first argument should be its options (an object) or its code (a function)`,
      { kind: "user" },
    );
  }
  return { options: first, code: codeOf(method, "second", second) };
};

/** A scenario's or step's hook's `(code)` or `({ tags, timeout }, code)`. */
const hookOf = (method: string, args: unknown[]): StepHookArguments => {
  const { options, code } = optionsAndCode(method, args);
  const { tags } = options as { tags?: unknown };
  if (tags != null && typeof tags !== "string") {
    throw new RuntimeError(
      `${method}'s tags option should be a tag expression (a string)`,
      { kind: "user" },
    );
  }
  return {
    code,
    timeout: ownTimeout(method, options),
    tags: tags ?? undefined,
  };
};

/** A run hook's `(code)` or `({ timeout }, code)`, on each worker's run. */
const runHookOf = (method: string, args: unknown[]): RunHookArguments => {
  const { options, code } = optionsAndCode(method, args);
  return {
    code,
    timeout: ownTimeout(method, options),
    name: undefined,
    on: "WORKER",
  };
};

/** `step` as code gets it: its data table and doc string read, each `undefined` when it has none. */
const stepOfCall = ({ pickle, arguments: written }: InvocationStep) => {
  let dataTable: DataTable | undefined;
  let docString: DocString | undefined;
  for (const argument of written) {
    if ("rows" in argument) {
      dataTable = new DataTable(argument);
    } else {
      const { content, mediaType } = argument;
      docString = {
        content,
        mediaType: mediaType === "" ? undefined : mediaType,
      };
    }
  }
  return { pickle, dataTable, docString };
};

/**
 * A snippet's code: double quotes, its first argument's `world` and `scenario` destructured, and its
 * `step` if the step has a data table or doc string, then the expression's arguments (one named as a
 * destructured one given `1`: `world1`); pending until it's written.
 */
const makeSnippet = (
  functionName: string,
  expression: GeneratedExpression,
  pickleStep: PickleStep,
) => {
  const { dataTable, docString } = pickleStep.argument ?? {};
  const own = [
    "world",
    "scenario",
    ...(dataTable || docString ? ["step"] : []),
  ];
  const parameterNames = [
    `{ ${own.join(", ")} }`,
    ...expression.parameterNames.map((name) =>
      own.includes(name) ? `${name}1` : name,
    ),
  ];
  return (
    `${functionName}("${escapedSource(expression, '"')}", (${parameterNames.join(", ")}) => {\n` +
    `  // ${snippetComment}\n  return scenario.pending();\n});`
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
        const parsed = {
          ...parameterTypeArguments(method, args),
          timeout: ownTimeout(method, args[0] as object),
        };
        // None, or no function: as it is, unchecked, as cucumber takes it (a wrong one fails each step).
        if (typeof parsed.transformer !== "function") {
          return parsed;
        }
        const code = parsed.transformer as Code;
        return {
          ...parsed,
          // The runner calls a transformer as cucumber does, its first object (`transformerThis`) as
          // `this`: the user's gets it as its first argument, the match's groups after it.
          transformer: function (this: unknown, ...match: string[]) {
            return code.call(undefined, this, ...match);
          },
        };
      },
      makeWorld: (method, args) => {
        const { makeWorld, timeout } = makeWorldArguments(method, args);
        const make = makeWorld as unknown as (made: object) => unknown;
        // The runtime's `(context, run)`: its function given `{ context, extensions, signal }`.
        return {
          makeWorld: (context, { extensions, signal }) =>
            make({ context, extensions, signal }),
          timeout,
        };
      },
      makeContext: makeContextArguments,
      // The host's timeouts (Vitest's); Vitest schedules its tests.
      timeouts: unsupported,
      parallelCanAssign: unsupported,
    },
    timeoutOf: (timeout) => {
      if (typeof timeout === "string") {
        throw new RuntimeError(
          `the timeout "${timeout}" can't be read (no tags here), give a number of milliseconds`,
          { kind: "user" },
        );
      }
      return timeout;
    },
    wrapped: false,
    compileTags: parseVitestTagExpression,
    call: (_code, { parameters, scenario, step, result }, world, signal) => ({
      args: [
        {
          world,
          scenario,
          ...(step && { step: stepOfCall(step) }),
          ...(result && { result }),
          signal,
        },
        ...parameters,
      ],
      thisArg: undefined,
    }),
    runHookCall: (context, signal) => ({
      args: [{ context, signal }],
      thisArg: undefined,
    }),
    transformerThis: (world, signal) => ({ world, signal }),
    // In its `step`: `call` puts them there.
    stepData: () => [],
    callback: false,
    returnsStatus: false,
  },
  // No World, no context, no limit (the host's: Vitest's), every scenario assignable
  // (Vitest schedules its tests), no coordinator (a `"COORDINATOR"` run hook refused at its call).
  settings: {
    timeouts: {},
    // Vitest's: each group of hooks stops at its first failure.
    skipRemainingHooks: {
      beforeAll: true,
      before: true,
      beforeStep: true,
      afterStep: true,
      after: true,
      afterAll: true,
    },
    parallelCanAssign: () => true,
    makeSnippet,
    coordinator: false,
  },
});
