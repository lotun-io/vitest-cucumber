// `@lotun/vitest-cucumber`: the support code API. The steps and hooks (typed by what the project
// registers, `Register`), `defineSupport` once per project (the World, the parameter types). A
// step package's own are types alone (`Support`, `ParameterTypes`).
import { TestStepResultStatus } from "@cucumber/messages";

export { DataTable } from "@lotun/cucumber-runtime";
export type { DocString } from "@lotun/cucumber-runtime";
export {
  After,
  AfterAll,
  AfterStep,
  Before,
  BeforeAll,
  BeforeStep,
  defineSupport,
  Given,
  Then,
  When,
} from "./worker/support/defineSupport.ts";

/** A test step result's status (`Status.FAILED`, …), as an After hook's `result` has it. */
export const Status = TestStepResultStatus;

export type {
  AfterParameter,
  AfterStepParameter,
  BeforeParameter,
  BeforeStepParameter,
  ContextOptions,
  Outcome,
  ParameterTypeDefinition,
  ParameterTypes,
  Register,
  StepData,
  StepPattern,
  Support,
  SupportOptions,
  SupportTypes,
} from "./types/api.ts";
