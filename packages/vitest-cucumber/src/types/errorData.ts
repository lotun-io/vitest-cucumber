// A main error as its failing module carries it (`../core/feature/failingModule.ts` writes it,
// `../worker/errors/failedModule.ts` makes it again where the module runs): plain data, JSON in the
// module's code. Anywhere.
import type { ParsedStack } from "@vitest/utils";

/** A part of an error's tree: an error, or a value that isn't one (a cut cycle its text). */
export type PartData = { error: ErrorData } | { value: unknown };

/** An error: its own fields, its frames parsed in main, its cause and an AggregateError's members. */
export interface ErrorData {
  name: string;
  message: string;
  /** Its stack as text (for whatever reads it but Vitest: a report). */
  stack: string;
  /** Its frames, parsed and filtered in main: what Vitest reads, as they are. */
  stacks: ParsedStack[];
  /** Its other own fields (`code`, …), each JSON's or its text. */
  fields: Record<string, unknown>;
  cause?: PartData;
  /** An AggregateError's members. */
  errors?: PartData[];
}
