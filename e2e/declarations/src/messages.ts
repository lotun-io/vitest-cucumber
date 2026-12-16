// Values typed by cucumber's messages (the project has no `@cucumber/messages` of its own): a
// hook's `pickle` and `result`, the types under them, `Status`.
import {
  Status,
  type AfterParameter,
  type AfterStepParameter,
} from "@lotun/vitest-cucumber";

export const status = Status;
export const failed = Status.FAILED;
export const pickleOf = ({ pickle }: AfterParameter) => pickle;
export const documentOf = ({ gherkinDocument }: AfterParameter) =>
  gherkinDocument;
export const resultOf = ({ result }: AfterParameter) => result;
export const statusOf = ({ result }: AfterParameter) => result?.status;
export const stepOf = ({ pickleStep }: AfterStepParameter) => pickleStep;
// Deeper than the hooks' own types: any message type.
export const tagsOf = ({ pickle }: AfterParameter) => pickle.tags;
export const argumentOf = ({ pickleStep }: AfterStepParameter) =>
  pickleStep.argument;
