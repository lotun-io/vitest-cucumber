// `@lotun/vitest-cucumber`: the support code API. The steps and hooks (typed by what the project
// registers, `Register`), `defineSupport()` once per project (its chain: the run's context, the
// World, the parameter types and steps). A step package's own are types alone (`Support`,
// `ParameterTypes`). The types the chain and the functions are inferred as are exported too, never
// written by hand: a project that emits declarations names them there (TS2883 without them).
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
  DefineHook,
  DefineRunHook,
  DefineStep,
  ExtendableSupport,
  Outcome,
  ParameterArguments,
  ParameterTypes,
  Register,
  StepData,
  Support,
  SupportBeforeContext,
  SupportBeforeWorld,
} from "./types/api.ts";
