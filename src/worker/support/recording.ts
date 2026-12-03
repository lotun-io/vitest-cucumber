// The support code's calls, recorded while it loads: each call's method, its arguments, where it
// was made (the first frame below the API's own function, but a library's own frames: Vitest maps a
// support file's frames to its source), in order. The plugin's own calls (`"@lotun"`) and, with
// `compatibility`, cucumber's (`"@cucumber"`: `../node/cucumberSupport.ts`) in one order. One
// recording at a time (the support files load one after the other); a call of the plugin's outside
// one is the plugin's error. Anywhere.
import type { Convention, SupportCall } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";

interface Recording {
  calls: SupportCall[];
  /** The project's root: each call's `uri` is from it. */
  cwd: string;
  /** Whether `defineSupport` was called (once per project). */
  supportCalled: boolean;
}

let current: Recording | undefined;

/** Starts recording the support code's calls (`cwd`: the project's root). */
export const startRecording = (cwd: string) => {
  current = { calls: [], cwd: slash(cwd), supportCalled: false };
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

/** How a call is recorded: whose API it is, and the folder of the library's own frames, if any. */
interface Recorded {
  /** Default: `"@lotun"`. */
  convention?: Convention;
  /** The library's folder (absolute, with `/`): its frames aren't the call's place. */
  library?: string;
}

/**
 * Records a call of `method` with `args`, made below the function `below` (its stack from there,
 * as it is; its place the first frame outside `library`).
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
  const stack = callStackBelow(below);
  const outside = library && `${library}/`;
  const frame = parseStacktrace(stack, { ignoreStackEntries: [] })
    .map((each) => ({ ...each, file: pathOf(each.file) }))
    .find(({ file }) => !outside || !file.startsWith(outside));
  const root = `${current.cwd}/`;
  current.calls.push({
    method,
    args,
    convention,
    stack,
    ...(frame && {
      location: {
        uri: frame.file.startsWith(root)
          ? frame.file.slice(root.length)
          : frame.file,
        line: frame.line,
        column: frame.column,
      },
    }),
  });
};

/** Marks `defineSupport` called: its second call is the plugin's error, at that call. */
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
export const supportDefined = (below: Function) => {
  if (current?.supportCalled) {
    throw callError("defineSupport is called once per project", below);
  }
  if (current) {
    current.supportCalled = true;
  }
};
