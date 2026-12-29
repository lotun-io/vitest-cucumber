// `"@cucumber/cucumber"`'s preset (`./presets.ts`): cucumber 13.3.0's convention, and the settings a
// run in its style starts with. Made afresh each call: the caller's own.
//
// Its convention:
// - A call is read and checked as cucumber's builder does (`./cucumberArguments.ts`); its
//   timeouts are made the runtime's (`cucumberTimeout`); `tags` are cucumber's tag expressions.
// - Code is called as cucumber calls it: `this` the World (a run hook's, the context), cucumber's
//   arguments, a step's data table (the runtime's `DataTable`, a port of cucumber's) and doc string
//   (its text) among them, its arity check, its callback form, its definition function wrapper.
// - Of the settings calls, `setWorldConstructor`, `setDefaultTimeout` (one number for steps and hooks)
//   and `setParallelCanAssign` are taken (`./settingsArguments.ts`).
//
// Its settings: cucumber's `World` (`../cucumber/world.ts`), a context of `{ parameters }`, 5000 ms for
// each step and hook, only a failed Before hook skipping the ones left, every scenario assignable, a
// coordinator, cucumber's snippet (`../runner/scenario/suggestion.ts`). Anywhere.
import { parse } from "@cucumber/tag-expressions";
import { DataTable } from "../cucumber/dataTable.ts";
import { World, worldMaker } from "../cucumber/world.ts";
import { cucumberSnippet } from "../runner/scenario/suggestion.ts";
import type { Preset } from "../types/convention.ts";
import {
  cucumberTimeout,
  parameterTypeArguments,
  runHookArguments,
  scenarioHookArguments,
  stepArguments,
  stepHookArguments,
} from "./cucumberArguments.ts";
import {
  defaultTimeoutArguments,
  parallelCanAssignArguments,
  unsupported,
  worldConstructorArguments,
} from "./settingsArguments.ts";

export const cucumberPreset = (): Preset => ({
  convention: {
    parseArguments: {
      step: stepArguments,
      scenarioHook: scenarioHookArguments,
      stepHook: stepHookArguments,
      runHook: runHookArguments,
      parameterType: parameterTypeArguments,
      // `makeWorld` and `makeContext` aren't cucumber's.
      makeWorld: worldConstructorArguments,
      makeContext: unsupported,
      timeouts: defaultTimeoutArguments,
      parallelCanAssign: parallelCanAssignArguments,
    },
    // Checked as each call is read (`stepArguments`, …): a number.
    timeoutOf: (timeout) => cucumberTimeout(Number(timeout)),
    wrapped: true,
    compileTags: parse,
    call: (code, { parameters, data, lengths }, world) => {
      const callback = Math.max(...lengths) + 1;
      return {
        args: [...parameters, ...data],
        thisArg: world,
        // Cucumber's `buildInvalidCodeLengthMessage`.
        ...(![...lengths, callback].includes(code.length) && {
          invalid: `function has ${String(code.length)} arguments, should have ${lengths.join(" or ")} (if synchronous or returning a promise) or ${String(callback)} (if accepting a callback)`,
        }),
      };
    },
    runHookCall: (context) => ({ args: [], thisArg: context }),
    // The plugin has a copy, with Cucumber's own `DataTable` (its `worker/node/cucumberMethods.ts`).
    stepData: (stepArguments) =>
      stepArguments.map((argument) =>
        "rows" in argument ? new DataTable(argument) : argument.content,
      ),
    callback: true,
    returnsStatus: true,
  },
  // Cucumber's builder's: its `World`, its context, 5000 ms, every scenario assignable (its
  // `reset`'s), its snippets; a coordinator, as cucumber's parallel runs have (its `"COORDINATOR"`
  // run hooks taken).
  settings: {
    makeWorld: worldMaker(World),
    makeContext: ({ parameters }) => ({ parameters }),
    timeouts: { hook: 5000, globalHook: 5000, step: 5000 },
    // Cucumber's: a failed Before hook alone skips the ones left.
    skipRemainingHooks: {
      beforeAll: false,
      before: true,
      beforeStep: false,
      afterStep: false,
      after: false,
      afterAll: false,
    },
    parallelCanAssign: () => true,
    makeSnippet: cucumberSnippet,
    coordinator: true,
  },
});
