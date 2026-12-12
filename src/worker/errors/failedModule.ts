// A main error made again where its failing module runs (`../../core/feature/failingModule.ts`): its
// tree from its data (`../../types/errorData.ts`), each error an `Error` (an `AggregateError` with
// its members), its name, message, fields, stack and parsed frames (`stacks`, which Vitest reads as
// they are) as main had them; thrown as a run's failures are (`thrownFor`: its AggregateErrors
// spread, each member a failure of its own). Anywhere.
import type { PartData } from "../../types/errorData.ts";
import { thrownFor } from "./serializedErrors.ts";

/** `part` made again: an error from its data, else its value. */
const rebuilt = (part: PartData): unknown => {
  if (!("error" in part)) {
    return part.value;
  }
  const { name, message, stack, stacks, fields, cause, errors } = part.error;
  const error = errors
    ? new AggregateError(errors.map(rebuilt), message)
    : new Error(message);
  Object.assign(error, fields, { stack, stacks });
  if (error.name !== name) {
    error.name = name;
  }
  if (cause) {
    error.cause = rebuilt(cause);
  }
  return error;
};

/** What a failing module throws for the main error of data `data`. */
export const failedWith = (data: PartData) =>
  thrownFor([{ value: rebuilt(data) }], "the feature file");
