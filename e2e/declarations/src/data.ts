// A step's data (`dataTable`, `docString`) and `DataTable` itself, the runtime's, re-exported by
// the root; its constructor's `PickleTable` is the runtime's `@cucumber/messages`, named by the
// plugin's entry while both resolve to one copy (one catalog range).
import { DataTable, type StepData } from "@lotun/vitest-cucumber";

export const tableOf = ({ dataTable }: StepData) => dataTable;
export const docOf = ({ docString }: StepData) => docString;
export const table = new DataTable([["a"]]);
export const sourceOf = (...args: ConstructorParameters<typeof DataTable>) =>
  args[0];
