// The plugin's own errors: the one place that writes the plugin's prefix (every sentence the plugin
// writes: config, feature file, support code, a run's, a bug's; never a user's error, a thrown
// value's step text or a summary), the places an error is about, a bug's report link. A package
// built on the plugin (Storybook's addon, `@lotun/storybook-cucumber`) writes its own errors here
// too, its name theirs (`owner`): the user reads which package to look at. Errors as trees
// (`notes/rewrite.md`, "Plugin errors as trees"): an error's frames the user's call's (its recorded
// stack: Vitest's code frame of the call), or a position's (a feature file's line), else where it's
// made (a config error: Vite's loading; a bug: its own); a list kind an AggregateError whatever its
// count (`pluginErrors`, the prefix on the top error only), each place a member with its own frames
// (`placeError`: two places are never one stack); a reason someone else wrote a `cause`.
// The runtime's errors get the prefix where a worker or page receives them
// (`../worker/errors/shownError.ts`: the runtime throws only where the support code runs). The messages' standard:
// `notes/rewrite.md`, "Error messages". Anywhere.
import { framesOf } from "./stackFrames.ts";

/** The plugin's package: an error's owner unless it says another. */
const plugin = "@lotun/vitest-cucumber";

/** An owner's prefix: its name in brackets. */
const prefixOf = (owner: string) => `[${owner}] `;

/** The prefix of the plugin's and of every package built on it (their scope's). */
const ownPrefix = /^\[@lotun\/[a-z-]+\] /;

/** Where the plugin's bugs are reported. */
const issues = "https://github.com/lotun-io/vitest-cucumber/issues";

/**
 * `owner`'s message: `message`'s first line (its sentence) after the owner's name, `ending` after
 * it; its other lines (a reason someone else wrote: a parser's, cucumber's) each indented under it,
 * as its places are.
 */
const messageOf = (owner: string, message: string, ending = "") => {
  const [sentence = "", ...rest] = message.split("\n");
  return [
    `${prefixOf(owner)}${sentence}${ending}`,
    ...rest.map((line) => `  ${line}`),
  ].join("\n");
};

/**
 * Whether `error` is the plugin's own, or a package's built on it (its message after its name),
 * not a bug.
 */
export const isPluginError = (error: unknown): error is Error =>
  error instanceof Error && ownPrefix.test(error.message);

/** `owner`'s message (the plugin's unless it says another): `message` after its name. */
export const pluginMessage = (message: string, owner = plugin) =>
  messageOf(owner, message);

/** `owner`'s message for a bug of its own: `message`, its sentence asking to report it. */
export const internalMessage = (message: string, owner = plugin) =>
  messageOf(
    owner,
    message,
    ` (a bug in ${owner}, please report it at ${issues})`,
  );

/**
 * The stack of an error whose message is `text`, its frames `stack`'s (`framesOf`): a V8 stack's
 * under the error's own first line, a Firefox or Safari one's as they are (such a stack has no
 * header); none, `""`.
 */
const stackWith = (text: string, stack: string) => {
  const { v8, frames } = framesOf(stack);
  if (frames.length === 0) {
    return "";
  }
  return (v8 ? [`Error: ${text}`, ...frames] : frames).join("\n");
};

/** A place's position: a file (an absolute path or a URL), its line and column (1-based). */
export interface Position {
  file: string;
  line: number;
  column: number;
}

/**
 * A frame Vitest reads as it is (`SerializedError["stacks"]`: `parseErrorStacktrace` returns it
 * unparsed, unmapped, unfiltered).
 */
interface ParsedFrame extends Position {
  method: string;
}

/**
 * `error`, whose message is `message`, at `position` alone: its one frame twice, parsed (`stacks`:
 * what Vitest reads, never mapped again, a page's own source maps left out; a frame's text at a
 * source position, the page maps again, `tmp/error-frames-spike/`) and as text (`stack`, a V8
 * frame: for whatever else reads it, a report, a console).
 */
const atPosition = <E extends Error>(
  error: E,
  message: string,
  { file, line, column }: Position,
) => {
  const stacks: ParsedFrame[] = [{ method: "", file, line, column }];
  return Object.assign(error, {
    stack: `Error: ${message}\n    at ${file}:${String(line)}:${String(column)}`,
    stacks,
  });
};

export interface PluginErrorOptions {
  cause?: unknown;
  /** Its frames: a stack's (the user's call's recorded one, a bug's own), `""` none. Default: where it's made. */
  stack?: string;
  /** Its one frame, a position found without a call (a feature file's line): `stack` left out. */
  position?: Position;
  /** A bug of the plugin's: its message asks to report it. */
  internal?: boolean;
  /** The package whose error it is, its name the message's prefix. Default: the plugin's. */
  owner?: string;
}

/**
 * An error of the plugin's, or of `owner`: `message` after its name (`pluginMessage`; a bug's,
 * `internalMessage`: its sentence its first line, a reason on the lines after it); its frames
 * `position`'s, else `stack`'s, else where it's made.
 */
export const pluginError = (
  message: string,
  {
    cause,
    stack,
    position,
    internal = false,
    owner = plugin,
  }: PluginErrorOptions = {},
) => {
  const text = internal
    ? internalMessage(message, owner)
    : pluginMessage(message, owner);
  const error = new Error(text, cause === undefined ? undefined : { cause });
  if (position) {
    return atPosition(error, text, position);
  }
  if (stack !== undefined) {
    // An own property in every engine (Firefox's `stack` is an accessor on `Error.prototype`, so
    // `delete` would bring the frames back), still a string as the types say.
    error.stack = stackWith(text, stack);
  }
  return error;
};

/**
 * A place an error is about: what's there (a call, as the user wrote it, or the plugin's own
 * words: a step, a definition), and where: a call's stack, recorded where it ran, or
 * a position found without a call (a feature's line, a definition the plugin read).
 */
export type ErrorPlace = (
  { what: string; stack: string } | { what: string; position: Position }
) & {
  /** A reason someone else wrote (cucumber's, a parser's). */
  cause?: unknown;
};

/**
 * A place as an error of its own, a member of the error it's a part of (`pluginErrors`): its
 * message what's there, no prefix; its frames the place's. A call's stack its frames as recorded
 * (`stackWith`: mapped where it's printed, as any stack); none, `""`. A position its one frame
 * (`atPosition`).
 */
export const placeError = (place: ErrorPlace): Error => {
  const message = place.what;
  const error = new Error(
    message,
    place.cause === undefined ? undefined : { cause: place.cause },
  );
  if ("stack" in place) {
    error.stack = stackWith(message, place.stack);
    return error;
  }
  return atPosition(error, message, place.position);
};

/**
 * A list of errors under `message` (a list kind's, whatever its count: one member too), a member
 * of another list: an AggregateError, `message` as it is (no prefix: only the top error has it),
 * no frames (its members have theirs).
 */
export const errorList = (
  message: string,
  members: readonly Error[],
  cause?: unknown,
) =>
  Object.assign(
    new AggregateError(
      members,
      message,
      cause === undefined ? undefined : { cause },
    ),
    { stack: "" },
  );

/**
 * The plugin's error that's a list (`errorList`), or `owner`'s: `message` after its name, the one
 * prefix of the tree.
 */
export const pluginErrors = (
  message: string,
  members: readonly Error[],
  { owner = plugin, cause }: { owner?: string; cause?: unknown } = {},
) => errorList(pluginMessage(message, owner), members, cause);
