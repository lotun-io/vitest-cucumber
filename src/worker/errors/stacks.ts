// A scenario step's error, shaped for Vitest's printer: the step's line in the feature file as its
// stack's first frame (in the stack's own format: V8's, Firefox's or Safari's), so Vitest's code
// frame is the Gherkin line, the step's definition the next frame. A hook's error at its
// definition: its call's frame as recorded (`CallFrame`), which Vitest maps as it maps the call's
// stack (in the page, the served module's place, mapped by main; a frame written at the
// definition's own place would be mapped again). A scenario's timeout at what was running: its
// frames first in Vitest's error's stack (`withFrames`, `../scenario/timeoutError.ts`). Anywhere.
import {
  ffOrSafariLineOf,
  framesOf,
  v8LineOf,
  withHeader,
} from "../../utils/stackFrames.ts";

/**
 * A frame at a place: a line of a feature file, or a definition's place where its call has no
 * recorded frame; its path (absolute), line and column.
 */
export interface StepFrame {
  file: string;
  line: number;
  column: number;
}

/** A definition's call's frame, as its recorded stack has it (a line, in its engine's format). */
export interface CallFrame {
  call: string;
}

/**
 * An error with `message`, `frame` as its only frame (if given: a step's a V8 line, a call's as
 * recorded, a Firefox or Safari one without the header such a stack doesn't have), and `cause`.
 */
export const errorAt = (
  message: string,
  frame: StepFrame | CallFrame | undefined,
  cause?: unknown,
) => {
  const error = new Error(message, cause === undefined ? undefined : { cause });
  const header = String(error);
  error.stack = !frame
    ? header
    : "call" in frame
      ? withHeader(frame.call, header)
      : `${header}\n${v8LineOf(frame)}`;
  return error;
};

/** `frame` as a line of a V8 stack or of a Firefox or Safari one. */
const lineOf = (frame: StepFrame, v8: boolean) =>
  v8 ? v8LineOf(frame) : ffOrSafariLineOf(frame);

/**
 * `stack` with `frames` as its first frames, in order, in the stack's own format, as Vitest will
 * parse it: Vitest reads a stack as V8's if any line is a V8 frame, else as Firefox's or Safari's,
 * each line `method@location` (it drops the others). So in a V8 stack after its header (`Name:
 * message`, a message's lines), in a Firefox or Safari one (no header) first, a `StepFrame` as
 * `@location`; a call's frame as recorded (the same engine's). A stack without frames of its own
 * gets them after its text, in its calls' format (V8's without one). The stack's own lines stay as
 * they are.
 */
export const withFrames = (
  stack: string,
  frames: readonly (StepFrame | CallFrame)[],
) => {
  const own = framesOf(stack);
  const calls = frames.flatMap((frame) =>
    "call" in frame ? [frame.call] : [],
  );
  const v8 =
    own.frames.length > 0 ? own.v8 : calls.every((call) => framesOf(call).v8);
  const lines = frames.map((frame) =>
    "call" in frame ? frame.call : lineOf(frame, v8),
  );
  if (!v8) {
    return [...lines, stack].join("\n");
  }
  if (own.frames.length === 0) {
    return [stack, ...lines].join("\n");
  }
  return [...own.header, ...lines, ...own.frames].join("\n");
};
