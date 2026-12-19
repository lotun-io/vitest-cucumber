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
  builtInParameterType,
  createParameterTypeRegistry,
} from "./runner/parameterTypes.ts";
export {
  createRuntime,
  type Runtime,
  type RuntimeOptions,
} from "./runner/runner.ts";
export {
  RuntimeError,
  runtimeErrorKind,
  runtimeUserError,
  type RuntimeErrorKind,
} from "./utils/errors.ts";
export { defaultRunOptions } from "./utils/runOptions.ts";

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
  ParameterTypeInfo,
  RunHookInfo,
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
  MakeSnippet,
  ParameterTypeArguments,
  Preset,
  PresetName,
  RunHookArguments,
  RunHookTarget,
  ScenarioHookArguments,
  Settings,
  StepArguments,
  StepHookArguments,
} from "./types/convention.ts";
export type { DocString } from "./types/docString.ts";
export type { Finished, Query } from "./types/query.ts";
export type {
  Run,
  RunHooks,
  RunHooksOptions,
  RunOptions,
  ScenarioRun,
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
  DefaultTimeouts,
  DefinitionLocation,
  ParallelCanAssign,
  SupportCall,
  TagCompiler,
  WorldFactory,
  WorldRun,
} from "./types/supportCode.ts";
