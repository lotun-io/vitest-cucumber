// A stack's frames as Vitest's parser reads them (`parseStacktrace`): a V8 stack if any line is a
// V8 frame (its header, `Name: message` and the message's lines, before the first), else a Firefox
// or Safari one (no header, each frame `method@location`, any other line dropped); a V8 stack
// given its error's header as it is now. Anywhere.

/** Vitest's test for a V8 frame (`CHROME_IE_STACK_REGEXP` in `@vitest/utils`, not exported). */
export const v8Frame = /^\s*at .*(?:\S:\d+|\(native\))/;

/** A Firefox or Safari frame: `method@location`. */
export const ffOrSafariFrame = /@/;

/**
 * `stack`'s frames, in its own format, whether it's V8's, and a V8 stack's header (its lines before
 * the first frame: `Name: message` and the message's lines; a Firefox or Safari stack has none).
 */
export const framesOf = (stack: string) => {
  const lines = stack.split("\n");
  const first = lines.findIndex((line) => v8Frame.test(line));
  return first === -1
    ? {
        v8: false,
        header: [],
        frames: lines.filter((line) => ffOrSafariFrame.test(line)),
      }
    : { v8: true, header: lines.slice(0, first), frames: lines.slice(first) };
};

/**
 * `stack` with `header` (its error's `Name: message`, as they are now) above its frames: a V8
 * stack's header is its error's name and message as they were when the stack was first read
 * (`Name` alone for an empty message), so an error given a new message gets a new header, as
 * Vitest's printer prints it from `name` and `message`. A Firefox or Safari stack (no header) and
 * one without frames left as they are.
 */
export const stackWithHeader = (stack: string, header: string) => {
  const { v8, frames } = framesOf(stack);
  return v8 ? `${header}\n${frames.join("\n")}` : stack;
};
