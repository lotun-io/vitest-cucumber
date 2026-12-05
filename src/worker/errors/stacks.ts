// A scenario step's error, shaped for Vitest's printer: the step's line in the feature file as its
// stack's first frame (in the stack's own format: V8's, Firefox's or Safari's), so Vitest's code
// frame is the Gherkin line, the step's definition the next frame. A hook's error at its
// definition: its call's frame as recorded (`CallFrame`), which Vitest maps as it maps the call's
// stack (in the page, the served module's place, mapped by main; a frame written at the
// definition's own place would be mapped again). Anywhere.
import { ffOrSafariFrame, v8Frame } from "../../utils/stackFrames.ts";

/** A frame at a line of a feature file: its path (absolute), line and column. */
export interface StepFrame {
  file: string;
  line: number;
  column: number;
}

/** A definition's call's frame, as its recorded stack has it (a line, in its engine's format). */
export interface CallFrame {
  call: string;
}

/** `frame` as a V8 stack line. */
const v8LineOf = ({ file, line, column }: StepFrame) =>
  `    at ${file}:${String(line)}:${String(column)}`;

/** `frame` as a Firefox or Safari stack line (no method). */
const ffOrSafariLineOf = ({ file, line, column }: StepFrame) =>
  `@${file}:${String(line)}:${String(column)}`;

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
      ? v8Frame.test(frame.call)
        ? `${header}\n${frame.call}`
        : frame.call
      : `${header}\n${v8LineOf(frame)}`;
  return error;
};

/**
 * `stack` with `frame` as its first frame, in the stack's own format, as Vitest will parse it:
 * Vitest reads a stack as V8's if any line is a V8 frame, else as Firefox's or Safari's, each line
 * `method@location` (it drops the others). So in a V8 stack after its header (`Name: message`, a
 * message's lines), in a Firefox or Safari one (no header) first as `@location`; a stack without
 * frames gets it after its text. The engine's own frames stay as they are.
 */
export const withStepFrame = (stack: string, frame: StepFrame) => {
  const lines = stack.split("\n");
  const v8Start = lines.findIndex((line) => v8Frame.test(line));
  if (v8Start !== -1) {
    return [
      ...lines.slice(0, v8Start),
      v8LineOf(frame),
      ...lines.slice(v8Start),
    ].join("\n");
  }
  if (lines.some((line) => ffOrSafariFrame.test(line))) {
    return `${ffOrSafariLineOf(frame)}\n${stack}`;
  }
  return `${stack}\n${v8LineOf(frame)}`;
};
