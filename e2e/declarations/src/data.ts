// A step's data (its `step`'s `dataTable`, `docString`) and `DataTable` itself, the runtime's, re-exported by
// the root; its constructor's `PickleTable` is the runtime's `@cucumber/messages`, named by the
// plugin's entry while both resolve to one copy (one catalog range).
import { DataTable, type StepParameter } from "@lotun/vitest-cucumber";

export const tableOf = ({ step }: StepParameter<unknown>) => step.dataTable;
export const docOf = ({ step }: StepParameter<unknown>) => step.docString;
export const table = new DataTable([["a"]]);
export const sourceOf = (...args: ConstructorParameters<typeof DataTable>) =>
  args[0];
