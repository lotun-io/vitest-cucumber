// The support code's calls, recorded while it loads: each call's method, its arguments and its
// stack (from the first frame below the API's own function, a library's own frames on top left
// out), in order; where each was made is its host's to read from its stack once the support code
// has loaded (`../platform/locate.ts`: node mode's worker reads it itself, its stacks mapped, a
// page asks main, which has the maps). The plugin's own calls (`"@lotun"`) and, with
// `compatibility`, cucumber's (`"@cucumber"`: `../node/cucumberSupport.ts`) in one order; each
// `defineSupport` call's stack (once per project: `../platform/locate.ts` checks it). One recording
// at a time (the support files load one after the other); a call of the plugin's outside one is the
// plugin's error. Anywhere.
import type { Convention, SupportCall } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";
import { framesOf } from "../../utils/stackFrames.ts";

/** What a recording gives: the calls, in order, and each `defineSupport` call's stack. */
export interface Recorded {
  calls: SupportCall[];
  supportStacks: string[];
}

let current: Recorded | undefined;

/** Starts recording the support code's calls. */
export const startRecording = () => {
  current = { calls: [], supportStacks: [] };
};

/** Stops recording: the calls, in order, and `defineSupport`'s. */
export const stopRecording = (): Recorded => {
  const recorded = current ?? { calls: [], supportStacks: [] };
  current = undefined;
  return recorded;
};

/** A frame's file as a path, with `/` (a `file:` URL's too). */
export const pathOf = (file: string) => {
  if (!file.startsWith("file://")) {
    return slash(file);
  }
  const path = decodeURIComponent(new URL(file).pathname);
  // Windows: `/C:/…`.
  return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path;
};

/** The stack of the user's call: it starts below `below` (the API's function the user called). */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
const callStackBelow = (below: Function) => {
  const holder = { stack: "" };
  Error.captureStackTrace(holder, below);
  return holder.stack;
};

/** An error of the plugin's at the user's call (its frames the call's: `callStackBelow`). */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const callError = (message: string, below: Function) =>
  pluginError(message, { stack: callStackBelow(below) });

/**
 * `stack` without the library's frames on top (`library`: its folder, with `/` at its end): from its
 * first frame outside it on (the user's call; a library's frame further down kept), its header kept.
 * Whole if every frame is the library's.
 */
const withoutLibraryFrames = (stack: string, library: string) => {
  const { v8, frames } = framesOf(stack);
  const first = frames.findIndex((line) => {
    const [frame] = parseStacktrace(line, { ignoreStackEntries: [] });
    return !frame || !pathOf(frame.file).startsWith(library);
  });
  if (first <= 0) {
    return stack;
  }
  const lines = stack.split("\n");
  const header = v8 ? lines.slice(0, lines.indexOf(frames[0] as string)) : [];
  return [...header, ...frames.slice(first)].join("\n");
};

/** How a call is recorded: whose API it is, and the folder of the library's own frames, if any. */
interface RecordedAs {
  /** Default: `"@lotun"`. */
  convention?: Convention;
  /** The library's folder (absolute, with `/`): its frames aren't the call's place. */
  library?: string;
  /** What the user called, where it isn't the method (`SupportCall["label"]`). */
  label?: string;
}

/**
 * Records a call of `method` with `args`, made below the function `below` (its stack from there,
 * `library`'s frames on top left out: `withoutLibraryFrames`; its place the stack's first frame,
 * located later).
 */
export const record = (
  method: string,
  args: unknown[],
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
  { convention = "@lotun", library, label }: RecordedAs = {},
) => {
  if (!current) {
    throw callError(
      `${method} can only be called while the support code loads (a support file's top level)`,
      below,
    );
  }
  const stack = library
    ? withoutLibraryFrames(callStackBelow(below), `${library}/`)
    : callStackBelow(below);
  current.calls.push({
    method,
    args,
    convention,
    stack,
    ...(label !== undefined && { label }),
  });
};

/** Records a `defineSupport` call, made below `below` (where the user called it). */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const supportDefined = (below: Function) => {
  current?.supportStacks.push(callStackBelow(below));
};
