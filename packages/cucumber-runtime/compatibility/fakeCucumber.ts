// The kit's samples' `@cucumber/fake-cucumber` (the package's Vitest config aliases it here): its
// functions record each call as the runtime's support call (`SupportCall`), its location the
// sample's line it was made on (its stack, which Vitest maps to the sample's source). Cucumber's
// calling convention: `this` the World. One sample's support code loads at a time (`recordSupport`).
import { DataTable } from "../src/cucumber/dataTable.ts";
import type {
  DefinitionLocation,
  SupportCall,
} from "../src/types/supportCode.ts";

/** The calls of the support code loading, if one is. */
let recording: SupportCall[] | undefined;

/** The first frame in a kit sample's file: its file's name, its line and column. */
const locationOf = (
  stack: string | undefined,
): DefinitionLocation | undefined => {
  for (const line of stack?.split("\n") ?? []) {
    const frame =
      /([^\s()]+\/compatibility-kit\/features\/[^\s():]+\.ts):(\d+):(\d+)/.exec(
        line,
      );
    if (frame) {
      const [, file = "", row = "0", column = "0"] = frame;
      return {
        uri: file.split("/").at(-1) ?? file,
        line: Number(row),
        column: Number(column),
      };
    }
  }
  return undefined;
};

/** A recording function for cucumber's `method`. */
const record =
  (method: string) =>
  (...args: unknown[]) => {
    if (!recording) {
      throw new Error(`${method} called while no sample's support code loads`);
    }
    const location = locationOf(new Error().stack);
    recording.push({ method, args, ...(location && { location }) });
  };

/** Records the calls `load` makes (a sample's support code as it's imported). */
export const recordSupport = async (load: () => Promise<unknown>) => {
  recording = [];
  try {
    await load();
    return recording;
  } finally {
    recording = undefined;
  }
};

export const Given = record("Given");
export const When = record("When");
export const Then = record("Then");
export const Before = record("Before");
export const After = record("After");
export const BeforeAll = record("BeforeAll");
export const AfterAll = record("AfterAll");
export const BeforeStep = record("BeforeStep");
export const AfterStep = record("AfterStep");
/** The reference implementation's `ParameterType`: cucumber's `defineParameterType`. */
export const ParameterType = record("defineParameterType");
export { DataTable };

/** The reference implementation's exceptions (their samples are left out: `./known.ts`). */
export class PendingException extends Error {}
export class SkippedException extends Error {}
