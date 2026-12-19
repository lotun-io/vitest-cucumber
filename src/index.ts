// `@lotun/vitest-cucumber`: the support code API. The steps and hooks (typed by what the project
// registers, `Register`), `defineSupport()` once per project (its builder: the run's context and
// the World, parameter types, extensions), `createExtension()` (a step package's, a project's
// group of steps: its builder's World, parameter types, extensions, steps and hooks). The types the
// builders and the functions are inferred as are exported too, never written by hand: a project
// that emits declarations names them there (TS2883 without them).
// Cucumber's message types the same way, by `./types/@cucumber/messages.ts`'s entry (the types
// import them from it, so it's in every program that imports this one).

export { DataTable } from "@lotun/cucumber-runtime";
export type { DocString } from "@lotun/cucumber-runtime";
export {
  After,
  AfterAll,
  AfterStep,
  Before,
  BeforeAll,
  BeforeStep,
  Given,
  Then,
  When,
  createExtension,
  defineSupport,
} from "./worker/support/defineSupport.ts";

/**
 * A test step result's status (`Status.FAILED`, …), as an After hook's `result` has it: cucumber's
 * enum, re-exported (TypeScript names it `Status`, a copy of it would be named by cucumber's).
 * From cucumber's package itself: through `./types/@cucumber/messages.ts`, tsdown declares it a
 * type alone (`type Status = messages_d_exports.TestStepResultStatus`).
 */
export { TestStepResultStatus as Status } from "@cucumber/messages";

export type {
  AfterParameter,
  AfterStepParameter,
  BeforeParameter,
  BeforeStepParameter,
  ContextOptions,
  CreateExtension,
  DefineHook,
  DefineRunHook,
  DefineStep,
  DefineSupport,
  Extension,
  ExtensionBuilder,
  ExtensionStage,
  Outcome,
  ParameterTypeDefinition,
  Register,
  StepData,
  Support,
  SupportBuilder,
  SupportMakers,
  SupportStage,
} from "./types/api.ts";
