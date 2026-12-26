// A function's timeout as the plugin shows it: the runtime's timeout (`RuntimeError`, which knows the limit
// that ran out, its milliseconds and what ran) in the plugin's words, one wording for both
// conventions, with a browser action it still waited for (Vitest's " while waiting for click":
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
const waiting = new WeakMap<
  RuntimeError<"timeout">,
  readonly PendingAction[]
>();

/** Says what `error`'s function still waited for, as it timed out. */
export const waitingFor = (
  error: RuntimeError<"timeout">,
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
const subject = { hook: "Hook", scenario: "Scenario", step: "Step" };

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
  error.name = "TimeoutError";
  error.stack = withFrames(`${error.name}: ${message}`, frames);
  return error;
};

/**
 * The runtime's `error` as the plugin shows it, at `step`'s line (what timed out ran for a Gherkin
 * step) and its definition (`places` finds it); `hookAdvice`, a hook's how to give it more time, where
 * Vitest's options aren't the host's.
 */
export const shownTimeout = (
  error: RuntimeError<"timeout">,
  {
    step,
    places,
    hookAdvice = advice.hook,
  }: {
    step?: StepFrame;
    places?: DefinitionPlaces;
    hookAdvice?: string | undefined;
  } = {},
) => {
  const { limit, milliseconds, definition } = error.timeout;
  const actions = waiting.get(error) ?? [];
  const names = actions.map(({ name }) => name).join(", ");
  const { uri, location } = placeOf(definition) ?? {};
  const defined =
    places && uri !== undefined && location
      ? [definitionFrame(places, uri, location)]
      : [];
  const action = framesOf(actions.at(-1)?.source?.stack ?? "").frames.map(
    (call): CallFrame => ({ call }),
  );
  return timeoutErrorAt(
    `${subject[limit]} timed out in ${String(milliseconds)}ms${names && ` while waiting for ${names}`}.${limit === "hook" ? hookAdvice : advice[limit]}`,
    step ? [step, ...defined, ...action] : [...action, ...defined],
  );
};
