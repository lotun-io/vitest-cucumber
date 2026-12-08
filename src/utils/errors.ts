// The plugin's own errors: the one place that writes the plugin's prefix (every sentence the plugin
// writes: config, feature file, support code, a run's, a bug's; never a user's error, a thrown
// value's step text or a summary), the places an error is about, a bug's report link. A package
// built on the plugin (Storybook's addon, `@lotun/storybook-cucumber`) writes its own errors here
// too, its name theirs (`owner`): the user reads which package to look at. An error's
// frames: the user's call's (its recorded stack: Vitest's code frame of the call), else none when it
// names places (a multi-place error: no frame is the right one), else where it's made (a config
// error: Vite's loading; a bug: its own). The runtime's errors (`RuntimeError`) become the plugin's
// at the boundary (`fromRuntime`: the support code built, a run's failures). The messages' standard:
// `notes/design.md`, "Error messages". Anywhere.
import type { Place, RuntimeError } from "@lotun/cucumber-runtime";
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

/** What a place's `what` says in the plugin's words: a call's method, as the user wrote it. */
const wording: Record<string, string> = { world: "defineSupport's world" };

/**
 * `places`, each on a line of its own, indented two spaces; what's there after it, `# <what>`, the
 * labels aligned.
 */
const placesText = (places: readonly Place[]) => {
  const width = Math.max(...places.map(({ place }) => place.length));
  return places
    .map(({ place, what }) =>
      what === undefined
        ? `\n  ${place}`
        : `\n  ${place.padEnd(width)} # ${wording[what] ?? what}`,
    )
    .join("");
};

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

export interface PluginErrorOptions {
  cause?: unknown;
  /** The places it's about, each on a line of its own under the sentence (`placesText`). */
  at?: readonly Place[];
  /**
   * Its frames: a stack's (the user's call's recorded one, a bug's own), `""` none. Default: where
   * it's made, unless it has places (none then).
   */
  stack?: string;
  /** A bug of the plugin's: its message asks to report it. */
  internal?: boolean;
  /** The package whose error it is, its name the message's prefix. Default: the plugin's. */
  owner?: string;
}

/**
 * An error of the plugin's, or of `owner`: `message` after its name (`pluginMessage`; a bug's,
 * `internalMessage`: its sentence its first line, a reason on the lines after it), then its places
 * (`at`); its frames `stack`'s, else as `PluginErrorOptions["stack"]` says.
 */
export const pluginError = (
  message: string,
  {
    cause,
    at = [],
    stack,
    internal = false,
    owner = plugin,
  }: PluginErrorOptions = {},
) => {
  const text = `${internal ? internalMessage(message, owner) : pluginMessage(message, owner)}${
    at.length > 0 ? placesText(at) : ""
  }`;
  const error = new Error(text, cause === undefined ? undefined : { cause });
  const frames = stack ?? (at.length > 0 ? "" : undefined);
  if (frames !== undefined) {
    // An own property in every engine (Firefox's `stack` is an accessor on `Error.prototype`, so
    // `delete` would bring the frames back), still a string as the types say.
    error.stack = stackWith(text, frames);
  }
  return error;
};

/**
 * The runtime's error as the plugin's: its sentence; a bug's, its own frames and the report's link;
 * a user's, its call's frames (its places then shown by the frames: not written), else its places;
 * its cause kept (never the runtime's error itself: its sentence twice, its frames the runtime's).
 */
export const fromRuntime = (error: RuntimeError) => {
  const cause = error.cause;
  if (error.kind === "internal") {
    return pluginError(error.message, {
      cause,
      at: error.at,
      stack: error.stack ?? "",
      internal: true,
    });
  }
  return error.callStack === undefined
    ? pluginError(error.message, { cause, at: error.at, stack: "" })
    : pluginError(error.message, { cause, stack: error.callStack });
};

/**
 * Whether `value` is the runtime's error: by its name and kind, not its class (main never loads the
 * runtime; a worker could load two copies of it).
 */
const isRuntimeError = (value: unknown): value is RuntimeError =>
  value instanceof Error && value.name === "RuntimeError" && "kind" in value;

/** `value` as the plugin shows it: a runtime's error the plugin's (`fromRuntime`), else itself. */
export const shownError = (value: unknown) =>
  isRuntimeError(value) ? fromRuntime(value) : value;
