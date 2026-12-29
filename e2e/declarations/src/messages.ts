// Values typed by cucumber's messages (the project has no `@cucumber/messages` of its own): a
// hook's `scenario`, `step` and `result.status`, the types under them, `Status`.
import {
  Status,
  type AfterParameter,
  type AfterStepParameter,
} from "@lotun/vitest-cucumber";

export const status = Status;
export const failed = Status.FAILED;
export const pickleOf = ({ scenario }: AfterParameter) => scenario.pickle;
export const documentOf = ({ scenario }: AfterParameter) =>
  scenario.gherkinDocument;
export const resultOf = ({ result }: AfterParameter) => result;
export const statusOf = ({ result }: AfterParameter) => result.status;
export const stepOf = ({ step }: AfterStepParameter) => step.pickle;
// Deeper than the hooks' own types: any message type.
export const tagsOf = ({ scenario }: AfterParameter) => scenario.pickle.tags;
export const argumentOf = ({ step }: AfterStepParameter) =>
  step.pickle.argument;
