// `@lotun/cucumber-runtime`: cucumber's runtime (a port of cucumber 13.3.0's `lib/runtime/`, on
// `@cucumber/core`), in any JavaScript environment. A host makes a runtime of its support code's
// calls (`createRuntime`: `Given`, `Before`, … as plain data, the functions users call the host's;
// every other setting optional, cucumber's API, `"@cucumber"`, the host's to give) and runs the
// BeforeAll hooks, the scenarios it chooses (a pickle each, an attempt at a time), then the
// AfterAll hooks. No `node:*` module, no dependency on `@cucumber/cucumber`, no state but each
// runtime's own. Anywhere.

// The runtime.
export { failuresOf } from "./runner/failures.ts";
export {
  builtInParameterType,
  createParameterTypeRegistry,
  type HostParameterType,
} from "./runner/parameterTypes.ts";
export {
  createRuntime,
  type Runtime,
  type RuntimeOptions,
} from "./runner/runner.ts";
export {
  RuntimeError,
  runtimeErrorKind,
  type RuntimeErrorKind,
} from "./utils/errors.ts";
export { defaultRunOptions } from "./utils/runOptions.ts";

// A host's settings: their defaults' pieces, to build its own on.
export { asyncScope, variableScope } from "./environment/scope.ts";
export { currentTimers, type Timers } from "./environment/timers.ts";
export { detectedUncaught } from "./environment/uncaught.ts";

// What the support code uses while it runs.
export { DataTable } from "./cucumber/dataTable.ts";

export type {
  AttachmentBody,
  CucumberApi,
  RecordAttachment,
  WorldAttachments,
  WorldConstructor,
  WorldOptions,
} from "./types/cucumber.ts";
export type { Finished, Query } from "./types/query.ts";
export type {
  FeatureGherkin,
  Run,
  RunOptions,
  ScenarioRun,
} from "./types/run.ts";
export type {
  Around,
  RuntimeEnvironment,
  Scope,
  Uncaught,
} from "./types/runtimeEnvironment.ts";
export type {
  Code,
  ContextFactory,
  Convention,
  Definition,
  DefinitionLocation,
  StepHook,
  SupportCall,
  SupportCode,
  TagCompiler,
  WorldFactory,
} from "./types/supportCode.ts";
