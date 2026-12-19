// `"@cucumber/cucumber"`'s preset (`Preset`, `./presets.ts`): its convention's rules
// (`ConventionRules`), a call made as cucumber's own API takes it, its code called as cucumber
// 13.3.0 calls it, and the settings a run in cucumber's style starts with. Its arguments read and
// checked as cucumber's builder does (`./cucumberArguments.ts`); a timeout cucumber's (`-1` none,
// `0` at once); `this` the World (a BeforeAll or AfterAll hook's: the run's context), cucumber's
// arguments, its arity check and its callback form; a step's data table (the runtime's `DataTable`,
// a port of cucumber's) and doc string (its text) each an argument of its own;
// `setDefinitionFunctionWrapper`'s wrapper applied; `tags` cucumber's tag expressions; a snippet
// cucumber's (`../runner/suggestion.ts`); of the settings calls, `setWorldConstructor`,
// `setDefaultTimeout` (one number for steps and hooks) and `setParallelCanAssign` taken
// (`./settingsArguments.ts`). Its settings: cucumber's `World` (`../cucumber/world.ts`), a context
// of `{ parameters }`, cucumber's 5000 ms default timeout, every scenario assignable, a coordinator
// (its `"COORDINATOR"` run hooks taken). Made afresh each call: the caller's own. Anywhere.
import { parse } from "@cucumber/tag-expressions";
import { DataTable } from "../cucumber/dataTable.ts";
import { World, worldMaker } from "../cucumber/world.ts";
import { cucumberSnippet } from "../runner/suggestion.ts";
import type { Preset } from "../types/convention.ts";
import {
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
      defaultTimeouts: defaultTimeoutArguments,
      parallelCanAssign: parallelCanAssignArguments,
    },
    wrapped: true,
    compileTags: parse,
    call: (code, { parameters, lengths }, world) => {
      const callback = Math.max(...lengths) + 1;
      return {
        args: parameters,
        thisArg: world,
        // Cucumber's `buildInvalidCodeLengthMessage`.
        ...(![...lengths, callback].includes(code.length) && {
          invalid: `function has ${String(code.length)} arguments, should have ${lengths.join(" or ")} (if synchronous or returning a promise) or ${String(callback)} (if accepting a callback)`,
        }),
      };
    },
    runHookCall: (context) => ({ args: [], thisArg: context }),
    stepData: (stepArguments) =>
      stepArguments.map((argument) =>
        "rows" in argument ? new DataTable(argument) : argument.content,
      ),
    callback: true,
  },
  // Cucumber's builder's: its `World`, its context, 5000 ms, every scenario assignable (its
  // `reset`'s), its snippets; a coordinator, as cucumber's parallel runs have (its `"COORDINATOR"`
  // run hooks taken).
  settings: {
    makeWorld: worldMaker(World),
    makeContext: ({ parameters }) => ({ parameters }),
    defaultTimeouts: { test: 5000, hook: 5000 },
    parallelCanAssign: () => true,
    makeSnippet: cucumberSnippet,
    coordinator: true,
  },
});
