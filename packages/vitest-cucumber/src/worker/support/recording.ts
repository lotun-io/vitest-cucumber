// The support code's calls, recorded while it loads: each call's method, its arguments and its
// stack (from the first frame below the API's own function: the user's call), in order; where each
// was made is its host's to read from its stack once the support code has loaded
// (`../platform/locate.ts`: node mode's worker reads it itself, its stacks mapped, a page asks
// main, which has the maps). The plugin's own calls (`"@lotun/vitest-cucumber"`) and, with
// `cucumberCompatibility("@cucumber/cucumber")`, cucumber's (`"@cucumber/cucumber"`: node mode's
// methods for cucumber, `../node/cucumberMethods.ts`) in one order; each `defineSupport` call's
// stack (once per project: `../platform/locate.ts` checks it), and its `.timeouts()`. One recording
// at a time (the support files load one after the other), the same for every copy of the plugin; a
// call outside one, or of another version of the plugin, is the plugin's error. Safari drops the
// frame of a function whose last act is a call (a tail call: `(sb) => sb.world(…)`), so a builder's
// call made so has no frame of the user's function: it's then at the call that was given the
// function (`callUser`). Anywhere.
import type { PresetName, SupportCall } from "@lotun/cucumber-runtime";
import type { DefaultTimeouts } from "../../types/api.ts";
import { pluginError } from "../../utils/errors.ts";
import { recordingKey } from "../../utils/names.ts";
import { framesOf } from "../../utils/stackFrames.ts";
import { version } from "../../utils/version.ts";

/** What a recording gives: the calls, in order, and each `defineSupport` call's stack. */
export interface Recorded {
  calls: SupportCall[];
  supportStacks: string[];
  /** The project's default timeouts (`.timeouts()`'s), none of them without it. */
  timeouts: DefaultTimeouts;
  /** That call's stack, `""` without it. */
  timeoutsStack: string;
}

/** A recording with nothing in it. */
const nothing = (): Recorded => ({
  calls: [],
  supportStacks: [],
  timeouts: {},
  timeoutsStack: "",
});

/**
 * Where the recording is kept: the same for every copy of the plugin (in a monorepo a shared folder
 * may have its own), so a call of any copy is in it. With the version of the copy that started it:
 * another version's may look different.
 */
const shared = globalThis as {
  [recordingKey]?: { version: string; recorded: Recorded } | undefined;
};

/** Starts recording the support code's calls. */
export const startRecording = () => {
  shared[recordingKey] = { version, recorded: nothing() };
};

/** Stops recording: the calls, in order, and `defineSupport`'s. */
export const stopRecording = (): Recorded => {
  const recorded = shared[recordingKey]?.recorded ?? nothing();
  shared[recordingKey] = undefined;
  return recorded;
};

/** The stack as it is below `below`. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
const stackBelow = (below: Function) => {
  const holder = { stack: "" };
  Error.captureStackTrace(holder, below);
  return holder.stack;
};

/**
 * The user's function the plugin is calling (`callUser`), the innermost: the first frame below the
 * plugin's function it was given to, and the stack its calls have if its own frame is gone.
 */
let calling: { outer: string | undefined; instead: string } | undefined;

/**
 * The stack of the user's call: it starts below `below` (the API's function the user called). If the
 * user's function that made it has no frame (Safari's tail call), the stack starts with the
 * plugin's two that called that function (`callUser` and its caller): `calling`'s instead.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const callStackBelow = (below: Function) => {
  const stack = stackBelow(below);
  return calling?.outer !== undefined &&
    framesOf(stack).frames[2] === calling.outer
    ? calling.instead
    : stack;
};

/**
 * Calls the user's `code` with `argument`, from the plugin's function `below` (called directly by
 * it: `callStackBelow` counts the two frames), which the user gave it to. A call `code` makes
 * without a frame of its own is at `instead`: by default the user's call of `below`.
 */
export const callUser = (
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
  code: (argument: unknown) => unknown,
  argument: unknown,
  instead = callStackBelow(below),
) => {
  const before = calling;
  calling = { outer: framesOf(stackBelow(below)).frames[0], instead };
  try {
    return code(argument);
  } finally {
    calling = before;
  }
};

/** An error of the plugin's at the user's call (its frames the call's: `callStackBelow`). */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const callError = (message: string, below: Function) =>
  pluginError(message, { stack: callStackBelow(below) });

/** The plugin's error for `name` called outside a recording, at the user's call. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
const outsideLoading = (name: string, below: Function) =>
  callError(
    `${name} can only be called while the support code loads (a support file's top level)`,
    below,
  );

/**
 * The recording a call of `name` made below `below` is for: an error at the user's call if none is
 * going on, or if another version of the plugin started it.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
const recordingFor = (name: string, below: Function) => {
  const current = shared[recordingKey];
  if (!current) {
    throw outsideLoading(name, below);
  }
  if (current.version !== version) {
    throw callError(
      `two versions of the plugin: ${current.version} loads the support code, this ${name} is ${version}'s. Install one version in both places`,
      below,
    );
  }
  return current.recorded;
};

/** How a call is recorded: whose API it is. */
interface RecordedAs {
  /** Default: `"@lotun/vitest-cucumber"`. */
  convention?: PresetName;
  /** What the user called, where it isn't the method: its name in the error outside a recording. */
  label?: string;
  /** The extension the call was made for (`SupportCall["builder"]`); none, the support's own. */
  builder?: object;
}

/**
 * Records a call of `method` with `args`, made below the function `below` (its stack from there; its
 * place the stack's first frame, located later).
 */
export const record = (
  method: string,
  args: unknown[],
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
  { convention = "@lotun/vitest-cucumber", label, builder }: RecordedAs = {},
) => {
  const { calls } = recordingFor(label ?? method, below);
  const stack = callStackBelow(below);
  calls.push({
    method,
    args,
    convention,
    stack,
    ...(builder && { builder }),
  });
};

/** Records the project's default timeouts, set below `below` (where the user called it). */
export const recordTimeouts = (
  timeouts: DefaultTimeouts,
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
) => {
  const recorded = recordingFor("timeouts", below);
  recorded.timeouts = timeouts;
  recorded.timeoutsStack = callStackBelow(below);
};

/** Records a `defineSupport` call, made below `below` (where the user called it). */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const supportDefined = (below: Function) => {
  recordingFor("defineSupport", below).supportStacks.push(
    callStackBelow(below),
  );
};
