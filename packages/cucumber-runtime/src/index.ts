// `@lotun/cucumber-runtime`: cucumber's runtime (a port of cucumber 13.3.0's `lib/runtime/`, on
// `@cucumber/core`), in any JavaScript environment. A host makes a runtime of its support code's
// calls (`createRuntime`: `Given`, `Before`, … as plain data, the functions users call the host's),
// the conventions they're read and called by and the settings a run starts with (a preset's,
// `createPreset`: cucumber's or the plugin's, as they are or changed; every other setting
// optional), and runs the BeforeAll hooks, the scenarios it chooses (a pickle each, an attempt at a
// time), then the AfterAll hooks. No `node:*` module, no dependency on `@cucumber/cucumber`, no
// state but each runtime's own. Anywhere.

// The runtime.
export {
  createRuntime,
  type Runtime,
  type RuntimeOptions,
} from "./runner/runner.ts";
export {
  builtInParameterType,
  createParameterTypeRegistry,
} from "./runner/support/parameterTypes.ts";
// What `createParameterTypeRegistry` gives, for a host to name.
export type { ParameterTypeRegistry } from "@cucumber/cucumber-expressions";
export type { TestCase } from "./runner/scenario/testCase.ts";
export { RuntimeError, type TimeoutDetails } from "./utils/errors.ts";
export { defaultRunOptions } from "./utils/runOptions.ts";

// A `timeout` as written in the support code, for a host's own calls that take one.
export { readTimeout } from "./utils/ownTimeout.ts";

// The runtime's presets: a convention's rules and its settings, cucumber's or the plugin's.
export { createPreset } from "./presets/presets.ts";

// A host's settings: their defaults' pieces, to build its own on.
export { asyncScope, variableScope } from "./environment/scope.ts";
export { currentTimers } from "./environment/timers.ts";
export { detectedUncaught } from "./environment/uncaught.ts";

// What the support code uses while it runs.
export { DataTable } from "./cucumber/dataTable.ts";

export type {
  Around,
  CaseHookInfo,
  CurrentDefinition,
  HostCodeInfo,
  ParameterTypeInfo,
  RunHookInfo,
  ScenarioInfo,
  SettingInfo,
  StepHookInfo,
  StepInfo,
} from "./types/around.ts";
export type { AttachmentBody, RecordAttachment } from "./types/attachments.ts";
export type {
  CodeCall,
  ConventionRules,
  Conventions,
  Invocation,
  InvocationResult,
  InvocationScenario,
  InvocationStep,
  MakeSnippet,
  ParameterTypeArguments,
  Preset,
  PresetName,
  RunHookArguments,
  RunHookTarget,
  ScenarioHookArguments,
  Settings,
  SkipRemainingHooks,
  StepArguments,
  StepHookArguments,
  WrittenTimeout,
} from "./types/convention.ts";
export type { DocString } from "./types/docString.ts";
export type { Finished, Query, RunFailure } from "./types/query.ts";
export type {
  BeforeDefinitionStart,
  BeforeFailure,
  Run,
  RunControl,
  RunHooksOptions,
  RunOptions,
  ScenarioControl,
  ScenarioRun,
  Timeouts,
  TransformError,
} from "./types/run.ts";
export type {
  HostParameterType,
  RuntimeEnvironment,
  Scope,
  Timers,
  Uncaught,
} from "./types/runtimeEnvironment.ts";
export type {
  Code,
  ContextFactory,
  ConventionName,
  DefinitionLocation,
  ExtensionObjects,
  ParallelCanAssign,
  SupportCall,
  TagCompiler,
  WorldFactory,
  WorldRun,
} from "./types/supportCode.ts";
