// A main error in the module that fails with it (a feature file's test module that can't be made:
// it doesn't parse, a tag Vitest can't take, anything main throws making it). The error crosses as
// its tree (`../../types/errorData.ts`: each error's name, message, own fields, cause and an
// AggregateError's members, as data in the module's code), made again where the module runs
// (`../../worker/errors/failedModule.ts`) and thrown as a run's failures are (its AggregateErrors
// spread: Vitest's runner would keep a thrown one's members only). Each error's frames are parsed
// here, with the project's frame filter (its `onStackTrace`: the plugin's cut of its own frames),
// into `stacks`, which Vitest reads as they are, never mapped or filtered again (`stacks` an error
// has already, a place's position, kept). Parsed as Vitest's printer parses them
// (`parseErrorStacktrace`: the filter asked once per error, its frames kept on it as `stacks`), so
// an error in several modules (the cause of every feature's error when the support files can't be
// listed) has the same frames in each: the filter holds a state per error (`../plugin/frames.ts`),
// and a second pass through it would leave every frame out. Parsed frames, not main's stack as text:
// where that's printed, a page's source maps would be applied to main's files.
//
// Thrown in a `describe`'s body, which the runner takes as the file's own error in a worker and in a
// page alike. Thrown as the module is imported, Vitest's browser tester would wrap it ("Failed to
// import test file", ours its cause). Main only.
import { parseErrorStacktrace } from "@vitest/utils/source-map";
import type { TestProject } from "vitest/node";
import type { ErrorData, PartData } from "../../types/errorData.ts";
import {
  headerOf,
  isAggregateError,
  isError,
  messageOf,
  nameOf,
  valueText,
} from "../../utils/errorTree.ts";
import { ownModule } from "../utils/ownModule.ts";
import { stringify } from "../utils/stringify.ts";

/** Vitest's frame filter (a project's `onStackTrace`), if it has one. */
type FrameFilter = TestProject["config"]["onStackTrace"] | undefined;

/** An error's own fields its data has apart (`ErrorData`). */
const apart = new Set([
  "name",
  "message",
  "stack",
  "stacks",
  "cause",
  "errors",
]);

/** A value as data: JSON's own kinds as they are, anything else its text. */
const plain = (value: unknown) =>
  value === null || ["string", "number", "boolean"].includes(typeof value)
    ? value
    : valueText(value);

/**
 * `error`'s frames: its own `stacks` as they are, else its stack's parsed, `filter`'s left out,
 * then kept on it as its `stacks` (Vitest's `parseErrorStacktrace`).
 */
const parsedFramesOf = (
  error: object,
  filter: FrameFilter,
): ErrorData["stacks"] =>
  // Vitest gives the filter the error it prints, whatever its kind.
  parseErrorStacktrace(error as Error, {
    ...(filter && { frameFilter: filter }),
  });

/**
 * `value` as data (`path`: the errors it hangs off): an error's, else the value; an error that's
 * one of `path` (a cycle) its header and `[Circular]`, as text.
 */
const partOf = (
  value: unknown,
  path: readonly object[],
  filter: FrameFilter,
): PartData => {
  if (!isError(value)) {
    return { value: plain(value) };
  }
  const aggregate = isAggregateError(value);
  if (path.includes(value)) {
    return { value: `${headerOf(value, aggregate)} [Circular]` };
  }
  const own = [...path, value];
  const stack =
    "stack" in value && typeof value.stack === "string" ? value.stack : "";
  const fields = Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !apart.has(key))
      .map(([key, field]) => [key, plain(field)]),
  );
  return {
    error: {
      name: nameOf(value),
      message: messageOf(value),
      stack,
      stacks: parsedFramesOf(value, filter),
      fields,
      ...("cause" in value && { cause: partOf(value.cause, own, filter) }),
      ...(aggregate && {
        errors: value.errors.map((member) => partOf(member, own, filter)),
      }),
    },
  };
};

/** `error` as its failing module carries it (`filter`: the project's frame filter). */
export const errorData = (error: unknown, filter?: FrameFilter) =>
  partOf(error, [], filter);

/**
 * The code of a test module that fails with `error` and no tests: a suite whose body throws it,
 * made again from its data (`filter`: the project's frame filter). The suite's name is never
 * shown: no suite is made, its body throws first.
 */
export const failingSuiteCode = (error: unknown, filter?: FrameFilter) =>
  [
    `import { failedWith } from ${stringify(ownModule("worker/errors/failedModule"))};`,
    `import { describe } from "vitest";`,
    `describe("feature", () => {`,
    `  throw failedWith(${stringify(errorData(error, filter))});`,
    "});",
  ].join("\n");
