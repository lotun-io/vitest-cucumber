// A stack's frames as Vitest's parser reads them (`parseStacktrace`): a V8 stack if any line is a
// V8 frame (its header, `Name: message` and the message's lines, before the first), else a Firefox
// or Safari one (no header, each frame `method@location`, any other line dropped). Anywhere.

/** Vitest's test for a V8 frame (`CHROME_IE_STACK_REGEXP` in `@vitest/utils`, not exported). */
export const v8Frame = /^\s*at .*(?:\S:\d+|\(native\))/;

/** A Firefox or Safari frame: `method@location`. */
export const ffOrSafariFrame = /@/;

/** `stack`'s frames, in its own format, and whether it's V8's (a header then goes above them). */
export const framesOf = (stack: string) => {
  const lines = stack.split("\n");
  const first = lines.findIndex((line) => v8Frame.test(line));
  return first === -1
    ? { v8: false, frames: lines.filter((line) => ffOrSafariFrame.test(line)) }
    : { v8: true, frames: lines.slice(first) };
};
