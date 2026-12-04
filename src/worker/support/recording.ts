// The support code's calls, recorded while it loads: each call's method, its arguments, where it
// was made and its stack (from the first frame below the API's own function, a library's own frames
// on top left out: Vitest maps a support file's frames to its source), in order. The plugin's own calls (`"@lotun"`) and, with
// `compatibility`, cucumber's (`"@cucumber"`: `../node/cucumberSupport.ts`) in one order. One
// recording at a time (the support files load one after the other); a call of the plugin's outside
// one is the plugin's error. Anywhere.
import type { Convention, SupportCall } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";
import { framesOf } from "../../utils/stackFrames.ts";

interface Recording {
  calls: SupportCall[];
  /** The project's root: each call's `uri` is from it. */
  cwd: string;
  /** Where `defineSupport` was called (once per project), once it is. */
  supportPlace?: string;
}

let current: Recording | undefined;

/** Starts recording the support code's calls (`cwd`: the project's root). */
export const startRecording = (cwd: string) => {
  current = { calls: [], cwd: slash(cwd) };
};

/** Stops recording: the calls, in order. */
export const stopRecording = (): SupportCall[] => {
  const calls = current?.calls ?? [];
  current = undefined;
  return calls;
};

/** A frame's file as a path, with `/` (a `file:` URL's too). */
const pathOf = (file: string) => {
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

/** Where `stack`'s first frame is: its file from the project's root (`cwd`), its line and column. */
const locationOf = (stack: string, cwd: string) => {
  const [first] = parseStacktrace(stack, { ignoreStackEntries: [] });
  if (!first) {
    return undefined;
  }
  const file = pathOf(first.file);
  const root = `${cwd}/`;
  return {
    uri: file.startsWith(root) ? file.slice(root.length) : file,
    line: first.line,
    column: first.column,
  };
};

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
interface Recorded {
  /** Default: `"@lotun"`. */
  convention?: Convention;
  /** The library's folder (absolute, with `/`): its frames aren't the call's place. */
  library?: string;
}

/**
 * Records a call of `method` with `args`, made below the function `below` (its stack from there,
 * `library`'s frames on top left out: `withoutLibraryFrames`; its place the stack's first frame).
 */
export const record = (
  method: string,
  args: unknown[],
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
  { convention = "@lotun", library }: Recorded = {},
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
  const location = locationOf(stack, current.cwd);
  current.calls.push({
    method,
    args,
    convention,
    stack,
    ...(location && { location }),
  });
};

/**
 * Marks `defineSupport` called (below `below`, where the user called it): its second call is the
 * plugin's error at both calls' places.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const supportDefined = (below: Function) => {
  if (!current) {
    return;
  }
  const location = locationOf(callStackBelow(below), current.cwd);
  const place = location
    ? `${location.uri}:${String(location.line)}`
    : "unknown";
  if (current.supportPlace !== undefined) {
    throw pluginError("defineSupport is called twice, keep one", {
      at: [
        { place: current.supportPlace, what: "defineSupport" },
        { place, what: "defineSupport" },
      ],
    });
  }
  current.supportPlace = place;
};
