// The summary's colors: the ANSI codes Node's `util.styleText` writes for the styles cucumber's theme
// names (`./theme.ts`), here without Node, so the summary composes in a page too. Whether they're
// written is the run's choice (`colors`: Vitest's output has them), as pretty-formatter asks its
// stream. A color closes with the default foreground and background (`39;49`), not `39` alone:
// Vitest prints an error's message inside red, and `tinyrainbow` replaces each `\x1b[39m` inside it
// with red's opening code; the summary starts with the same code (`textStart`), so its plain text
// is the terminal's own color, not Vitest's red (the message's first line, the step's, stays red).
// Anywhere.

/** The default foreground and background: a color's close, and the summary's start. */
const defaultColors = "\u001b[39;49m";

/** Each style's opening and closing codes (Node's `util.inspect.colors`; a color's close ours). */
const codes = {
  bold: ["\u001b[1m", "\u001b[22m"],
  italic: ["\u001b[3m", "\u001b[23m"],
  red: ["\u001b[31m", defaultColors],
  green: ["\u001b[32m", defaultColors],
  yellow: ["\u001b[33m", defaultColors],
  blue: ["\u001b[34m", defaultColors],
  magenta: ["\u001b[35m", defaultColors],
  cyan: ["\u001b[36m", defaultColors],
  gray: ["\u001b[90m", defaultColors],
  blackBright: ["\u001b[90m", defaultColors],
} as const satisfies Record<string, readonly [string, string]>;

export type Style = keyof typeof codes;

/** Styles text, or not: pretty-formatter's `TextBuilder` writes through it. */
export type Styler = (text: string, style?: Style | readonly Style[]) => string;

/** A styler that writes the codes with `colors`, and none without. */
export const stylerOf =
  ({ colors }: { colors: boolean }): Styler =>
  (text, style) => {
    if (!colors || !style) {
      return text;
    }
    // As `styleText`: the first style outermost.
    return [style]
      .flat()
      .reduceRight(
        (styled, name) => `${codes[name][0]}${styled}${codes[name][1]}`,
        text,
      );
  };

/** What the summary's text starts with: the terminal's own colors (none without `colors`). */
export const textStart = ({ colors }: { colors: boolean }) =>
  colors ? defaultColors : "";
