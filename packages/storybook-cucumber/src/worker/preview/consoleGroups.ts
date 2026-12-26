// A failed scenario's error in the browser's console: the play
// throws it as it is and Storybook logs it (`console.error`, or `logger.error` with the error
// screen when the story's `throwPlayFunctionExceptions` isn't `false`), which no engine's console
// shows all of: an AggregateError's members (none shows them; Firefox's only as the error is
// expanded), and a cause chain that repeats (Chrome's console never ends drawing it: it fetches
// each cause again, a new handle each time, the entry left empty). So each scenario that fails
// has a console group, `Scenario: <name>`, opened as the play throws: Storybook's log of the error
// lands in it, and at Storybook's next phase (`STORY_RENDER_PHASE_CHANGED`: after its log, the
// story's own or the next render's) its AggregateErrors' members follow and the group closes.
// What Storybook logs has its cause chain cut where it repeats, as node and browser mode cut it
// (`[Circular]`). The frames are the engine's, as Storybook's own logs have them. The preview only.
import {
  headerOf,
  isAggregateError,
  isError,
  messageOf,
  nameOf,
} from "@lotun/vitest-cucumber/internal/platform";
import { STORY_RENDER_PHASE_CHANGED } from "storybook/internal/core-events";
import { addons } from "storybook/preview-api";
import type { StoryContextLike } from "../story.ts";

/**
 * Logs the members of every AggregateError in `value`'s tree, each its own `console.error`: the
 * top one's (`top`: the error just logged above them, or the group's label) as they are, one in a
 * cause chain in a group labelled by its header; a member that's itself an AggregateError the
 * label of its own group (its stack there too), its members in it; a member that's one of its
 * ancestors (`path`, as node and browser mode) its header and `[Circular]`. A cause chain stops
 * where it repeats.
 */
const logMembers = (
  value: unknown,
  path: ReadonlySet<object>,
  top: boolean,
) => {
  const chain = new Set(path);
  for (
    let each: unknown = value;
    isError(each) && !chain.has(each);
    each = Reflect.get(each, "cause")
  ) {
    chain.add(each);
    if (isAggregateError(each)) {
      const grouped = !(top && each === value);
      if (grouped) {
        console.group(headerOf(each));
      }
      for (const member of each.errors) {
        if (isError(member) && chain.has(member)) {
          console.error(`${headerOf(member)} [Circular]`);
        } else if (isAggregateError(member)) {
          console.group(member);
          logMembers(member, chain, true);
          console.groupEnd();
        } else {
          console.error(withoutCycles(member));
          logMembers(member, chain, false);
        }
      }
      if (grouped) {
        console.groupEnd();
      }
    }
  }
};

/**
 * `error` as a console draws it, its cause `cause`: a new error of its name, message and stack
 * (only where a cause chain repeats, which only the console sees: Storybook's panel reads those
 * three too).
 */
const copyWith = (error: object, cause: unknown) => {
  // An own `cause` only if there's one: Firefox's console draws one that's `undefined` too.
  const copy = new Error(
    messageOf(error),
    cause === undefined ? undefined : { cause },
  );
  copy.name = nameOf(error);
  const stack: unknown = Reflect.get(error, "stack");
  copy.stack = typeof stack === "string" ? stack : headerOf(error);
  return copy;
};

/**
 * Where a cause chain repeats `error`: an error (Chrome's console draws a cause that's text only
 * if it reads as an error's stack, frames and all), `error`'s name, its header and `[Circular]` its
 * stack (no frames: nothing threw it), as node and browser mode.
 */
const circularOf = (error: object) => {
  const circular = copyWith(error, undefined);
  const header = `${headerOf(error)} [Circular]`;
  circular.message = header.startsWith(`${circular.name}: `)
    ? header.slice(`${circular.name}: `.length)
    : "[Circular]";
  circular.stack = header;
  return circular;
};

/**
 * `value`, or, if its cause chain repeats, a copy of the chain down to the repeat, the repeated
 * cause `circularOf`'s.
 */
export const withoutCycles = (value: unknown): unknown => {
  const chain = new Set<object>();
  let each = value;
  while (isError(each) && !chain.has(each)) {
    chain.add(each);
    each = Reflect.get(each, "cause");
  }
  if (!isError(each)) {
    return value;
  }
  let cause: unknown = circularOf(each);
  for (const error of [...chain].toReversed()) {
    cause = copyWith(error, cause);
  }
  return cause;
};

/**
 * Whether Storybook logs the error a story's play throws (`parameters`, the story's): its
 * `console.error` if `throwPlayFunctionExceptions` is `false` (Storybook's own default), else its
 * `logger.error`, silent only at the `silent` log level (`LOGLEVEL`, Storybook's `--loglevel`).
 */
const logsPlayError = (parameters: StoryContextLike["parameters"]) =>
  parameters?.throwPlayFunctionExceptions === false ||
  Reflect.get(globalThis, "LOGLEVEL") !== "silent";

interface PhaseChange {
  newPhase?: string;
  storyId?: string;
}

/**
 * What the play of story `context` throws for its failure `thrown` (its cause chain cut where it
 * repeats), logged in a console group `label`: Storybook's log of it, then its AggregateErrors'
 * members, the group closed at Storybook's next phase (any but its own `errored`). Nothing logged
 * if Storybook logs nothing.
 */
export const groupedFailure = (
  thrown: unknown,
  label: string,
  { id, parameters }: Pick<StoryContextLike, "id" | "parameters">,
): unknown => {
  if (!logsPlayError(parameters)) {
    return thrown;
  }
  const channel = addons.getChannel();
  console.group(label);
  const close = ({ newPhase, storyId }: PhaseChange) => {
    if (storyId === id && newPhase === "errored") {
      return;
    }
    channel.off(STORY_RENDER_PHASE_CHANGED, close);
    logMembers(thrown, new Set(), true);
    console.groupEnd();
  };
  channel.on(STORY_RENDER_PHASE_CHANGED, close);
  return withoutCycles(thrown);
};

/** Logs `errors`, no play's (a scenario's After hooks', its story left), in a console group `label`. */
export const logFailures = (errors: readonly unknown[], label: string) => {
  console.group(label);
  for (const error of errors) {
    console.error(withoutCycles(error));
    logMembers(error, new Set(), true);
  }
  console.groupEnd();
};

/**
 * `thrown`, no story's failure (AfterAll's: Storybook logs a project hook's error as it fails),
 * its cause chain cut where it repeats, its AggregateErrors' members logged first (a group for the
 * top one too, labelled by its header).
 */
export const membersLogged = (thrown: unknown): unknown => {
  logMembers(thrown, new Set(), false);
  return withoutCycles(thrown);
};
