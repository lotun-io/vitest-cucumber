// A stack's frames as Vitest's parser reads them (`@vitest/utils`' `parseStacktrace`): a V8 stack
// if its V8 frame test matches anywhere in it (its header, `Name: message` and the message's lines,
// before the first such line), else a Firefox or Safari one (no header, each frame what Vitest's
// `parseSingleFFOrSafariStack` reads, `method@location`, any other line dropped). And a stack's
// frames under a header of one's own (`withHeader`), and a place written as a frame of each format
// (`v8LineOf`, `ffOrSafariLineOf`). Kept identical in the plugin
// (`src/utils/stackFrames.ts`) and the runtime (`packages/cucumber-runtime/src/utils/`), which
// can't import the plugin: a unit test compares them (`src/utils/__tests__/stackFrames.test.ts`).
// Anywhere.
import { parseSingleFFOrSafariStack } from "@vitest/utils/source-map";

/** Vitest's test for a V8 frame (`CHROME_IE_STACK_REGEXP` in `@vitest/utils`, not exported). */
const v8Frame = /^\s*at .*(?:\S:\d+|\(native\))/m;

/** A frame's place: its file (a path or a URL), its line and column (1-based). */
interface FramePlace {
  file: string;
  line: number;
  column: number;
}

/** `place` as a V8 stack line (no method). */
export const v8LineOf = ({ file, line, column }: FramePlace) =>
  `    at ${file}:${String(line)}:${String(column)}`;

/** `place` as a Firefox or Safari stack line (no method). */
export const ffOrSafariLineOf = ({ file, line, column }: FramePlace) =>
  `@${file}:${String(line)}:${String(column)}`;

/**
 * `stack`'s frames, in its own format, whether it's V8's, and a V8 stack's header (its lines before
 * the first frame: `Name: message` and the message's lines; a Firefox or Safari stack has none). A
 * V8 stack's frames are its lines from the first on, as they are.
 */
export const framesOf = (stack: string) => {
  const lines = stack.split("\n");
  if (!v8Frame.test(stack)) {
    return {
      v8: false,
      header: [],
      frames: lines.filter((line) => parseSingleFFOrSafariStack(line)),
    };
  }
  const first = lines.findIndex((line) => v8Frame.test(line));
  return {
    v8: true,
    header: lines.slice(0, first),
    frames: lines.slice(first),
  };
};

/**
 * `stack`'s frames under `header` (an error's first line, `Name: message`): a V8 stack's lines from
 * its first frame on after it (its own header replaced), a Firefox or Safari one as it is (such a
 * stack has none, and a header there would be read as a frame); no frames, `""`. Its frames' lines
 * are never changed: `framesOf`'s are told only to find where they start and whether there are any.
 */
export const withHeader = (stack: string, header: string) => {
  const { v8, frames } = framesOf(stack);
  if (frames.length === 0) {
    return "";
  }
  return v8 ? [header, ...frames].join("\n") : stack;
};
