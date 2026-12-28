// A function's timeout as the plugin shows it: the runtime's (a `RuntimeError`, its sentence "Step timed out
// in 50ms"), with how to give it more time (by its limit, `timeout.kind`: Vitest's options), one wording for
// both conventions, and a browser action it still waited for (Vitest's " while waiting for click":
// `../vitest/callDeadline.ts` says which), at what timed out. Its frames, its own none (it was made in a
// timer): a Gherkin step's line, for its code, its step hooks and its arguments, then the
// definition's, then the pending action's; for anything else the pending action's first, as
// Vitest has it, then the definition's. No cause: its frames say what hung. Anywhere.
import type { SourceReference } from "@cucumber/messages";
import type { CurrentDefinition, RuntimeError } from "@lotun/cucumber-runtime";
import { framesOf } from "../../utils/stackFrames.ts";
import {
  type CallFrame,
  type StepFrame,
  withFrames,
} from "../errors/stacks.ts";
import { definitionFrame, type DefinitionPlaces } from "./frames.ts";

/** A browser action a function still waited for: its name (`click`), where the user called it. */
export interface PendingAction {
  name: string;
  source: Error | undefined;
}

/** What each timeout's function still waited for. */
const waiting = new WeakMap<RuntimeError, readonly PendingAction[]>();

/** Says what `error`'s function still waited for, as it timed out. */
export const waitingFor = (
  error: RuntimeError,
  actions: readonly PendingAction[],
) => {
  waiting.set(error, actions);
};

/** What a timeout says after its first sentence: how to give it more time. */
const advice = {
  hook: '\nIf this is a long-running hook, give it a timeout option or configure it globally with "hookTimeout".',
  scenario:
    '\nIf this is a long-running scenario, give it a tag with a timeout or configure it globally with "testTimeout".',
  step: "",
};
/** The same for the host's own code (a story's loaders), which takes no option of its own. */
const hostAdvice = {
  hook: '\nIf this takes long, configure its limit with "hookTimeout".',
  scenario: '\nIf this takes long, configure its limit with "testTimeout".',
  step: "",
};

/** Where `definition` was defined, if it has a place (a preset's or a host's own hasn't). */
export const placeOf = (
  definition: CurrentDefinition,
): SourceReference | undefined => {
  switch (definition.kind) {
    case "Step":
      return definition.stepDefinition.sourceReference;
    case "ParameterType":
    case "BeforeStep":
    case "AfterStep":
    case "World":
    case "Context":
      return definition.sourceReference;
    case "Host":
      return undefined;
    default:
      return definition.hook.sourceReference;
  }
};

/** An error as it's shown: `message`, `frames` its only ones. */
export const timeoutErrorAt = (
  message: string,
  frames: readonly (StepFrame | CallFrame)[],
) => {
  const error = new Error(message);
  error.stack = withFrames(`Error: ${message}`, frames);
  return error;
};

/**
 * The runtime's timeout, `error`, as the plugin shows it, at `step`'s line (what timed out ran for a Gherkin
 * step) and its definition (`places` finds it).
 */
export const shownTimeout = (
  error: RuntimeError,
  {
    step,
    places,
  }: {
    step?: StepFrame;
    places?: DefinitionPlaces;
  } = {},
) => {
  const { message, definition, timeout } = error;
  const actions = waiting.get(error) ?? [];
  const names = actions.map(({ name }) => name).join(", ");
  const { uri, location } = (definition && placeOf(definition)) ?? {};
  const defined =
    places && uri !== undefined && location
      ? [definitionFrame(places, uri, location)]
      : [];
  const action = framesOf(actions.at(-1)?.source?.stack ?? "").frames.map(
    (call): CallFrame => ({ call }),
  );
  const moreTime = (definition?.kind === "Host" ? hostAdvice : advice)[
    timeout?.kind ?? "step"
  ];
  return timeoutErrorAt(
    `${message}${names && ` while waiting for ${names}`}.${moreTime}`,
    step ? [step, ...defined, ...action] : [...action, ...defined],
  );
};
