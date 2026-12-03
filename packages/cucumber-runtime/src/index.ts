// `@lotun/cucumber-runtime`: cucumber's runtime (a port of cucumber 13.3.0's `lib/runtime/`, on
// `@cucumber/core`), in any JavaScript environment. A host builds the support code from its calls
// (`buildSupportCode`: `Given`, `Before`, … as plain data; the functions users call are the host's),
// makes a runtime (`createRuntime`, every setting optional) and runs the BeforeAll hooks, the
// scenarios it chooses (a pickle each, an attempt at a time), then the AfterAll hooks. No `node:*`
// module, no dependency on `@cucumber/cucumber`, no state but each runtime's own. Anywhere.

// The runtime.
export { failuresOf } from "./runner/failures.ts";
export {
  createRuntime,
  type Runtime,
  type RuntimeOptions,
} from "./runner/runner.ts";
export { buildSupportCode } from "./runner/supportCode.ts";
export {
  RuntimeError,
  type Place,
  type RuntimeErrorOptions,
} from "./utils/errors.ts";
export { defaultRunOptions } from "./utils/runOptions.ts";

// A host's settings: their defaults' pieces, to build its own on.
export { asyncScope, variableScope } from "./environment/scope.ts";
export { currentTimers, type Timers } from "./environment/timers.ts";
export { detectedUncaught } from "./environment/uncaught.ts";
export { createUncaught } from "./runner/uncaught.ts";

// What the support code uses while it runs.
export { DataTable } from "./cucumber/dataTable.ts";
export { World } from "./cucumber/world.ts";
export { wrapPromiseWithTimeout } from "./runner/timeout.ts";

export type { Finished, Query } from "./types/query.ts";
export type {
  FeatureGherkin,
  Run,
  RunOptions,
  ScenarioRun,
} from "./types/run.ts";
export type {
  RuntimeEnvironment,
  Scope,
  Uncaught,
} from "./types/runtimeEnvironment.ts";
export type {
  Code,
  Convention,
  Definition,
  DefinitionLocation,
  StepHook,
  SupportCall,
  SupportCode,
  TagCompiler,
  WorldConstructor,
  WorldFactory,
} from "./types/supportCode.ts";
export type {
  AttachmentBytes,
  AttachmentStream,
  ICreateAttachment,
  ICreateAttachmentOptions,
  ICreateLink,
  ICreateLog,
  IWorld,
  IWorldOptions,
} from "./types/world.ts";
