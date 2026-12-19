// A scenario's timeout at what was running: as its test's signal aborts with Vitest's timeout
// (`TestTimeoutError`, `HookTimeoutError`, told by name), the code the runtime is running
// (`runtime.currentDefinition()`) put first in that error's stack, the error Vitest then reports: a
// step's or step hook's Gherkin line and its definition's frame; a parameter type's transformer,
// its step's line and the parameter type's own call; a Before or After hook's definition's frame
// alone, the World's maker's call's (`sb({ world })`); none for one without a place (a preset's or
// a host's own) (`../errors/stacks.ts`' `withFrames`). So Vitest's code frame is the step's or
// hook's, not `featureTest(…)`'s (where Vitest declared the test: its timeout's stack);
// `core/plugin/frames.ts` cuts the plugin's frames below them. Its `cause` the kind of definition
// still running (`./timeoutCause.ts`), its message untouched (the user's calls, 2026-12-15 and
// 2026-12-18); any other reason (a cancelled run, Storybook's own) left as it is, one that can't be
// read or written too. The listener is synchronous, added before the run starts: Vitest rejects the
// test with that error right after it aborts the signal. Vitest's hosts only.
import type {
  GherkinDocument,
  Location,
  PickleStep,
  SourceReference,
} from "@cucumber/messages";
import type { CurrentDefinition } from "@lotun/cucumber-runtime";
import { isError } from "../../utils/errorTree.ts";
import {
  type CallFrame,
  type StepFrame,
  withFrames,
} from "../errors/stacks.ts";
import {
  definitionFrame,
  type ScenarioOf,
  stepFrame,
} from "../scenario/outcome.ts";
import { timeoutCause } from "./timeoutCause.ts";

/** Vitest's timeouts, by their errors' names. */
const timeouts = new Set(["TestTimeoutError", "HookTimeoutError"]);

/** What a scenario's frames are found in: its feature, its project's root, its definitions' calls. */
export interface TimeoutScenario extends Pick<
  ScenarioOf,
  "root" | "uri" | "callFrames"
> {
  document: GherkinDocument;
}

/** Each Gherkin step's location in `document`, by its id (a background's, a scenario's, a rule's). */
const stepLocations = (document: GherkinDocument) =>
  new Map<string, Location>(
    (document.feature?.children ?? [])
      .flatMap(({ background, scenario, rule }) => [
        ...(background?.steps ?? []),
        ...(scenario?.steps ?? []),
        ...(rule?.children ?? []).flatMap((child) => [
          ...(child.background?.steps ?? []),
          ...(child.scenario?.steps ?? []),
        ]),
      ])
      .map(({ id, location }) => [id, location]),
  );

/** Where `running` was defined (none: no place), and its Gherkin step, if it runs for one. */
const placeOf = (
  running: CurrentDefinition,
): {
  place: SourceReference | undefined;
  pickleStep: PickleStep | undefined;
} => {
  switch (running.kind) {
    case "Step":
      return {
        place: running.stepDefinition.sourceReference,
        pickleStep: running.pickleStep,
      };
    case "ParameterType":
      return {
        place: running.sourceReference,
        pickleStep: running.step.pickleStep,
      };
    case "BeforeStep":
    case "AfterStep":
      return { place: running.sourceReference, pickleStep: running.pickleStep };
    case "World":
    case "Context":
      return { place: running.sourceReference, pickleStep: undefined };
    default:
      return { place: running.hook.sourceReference, pickleStep: undefined };
  }
};

/**
 * `running`'s frames, in order: its Gherkin step's line (a step's, a step hook's, a parameter
 * type's making a step's argument), then its definition's (`definitionFrame`: a parameter type's,
 * a settings maker's call); none it has no place for.
 */
const framesOf = (
  running: CurrentDefinition,
  scenario: TimeoutScenario,
): (StepFrame | CallFrame)[] => {
  const { place, pickleStep } = placeOf(running);
  const { uri, location } = place ?? {};
  const at =
    uri === undefined || !location
      ? undefined
      : definitionFrame(scenario, uri, location);
  const definition = at ? [at] : [];
  if (!pickleStep) {
    return definition;
  }
  const line = stepLocations(scenario.document).get(
    pickleStep.astNodeIds[0] ?? "",
  );
  return [...(line ? [stepFrame(scenario, line)] : []), ...definition];
};

/**
 * Listens to `signal` for Vitest's timeout, its error's stack and `cause` given what `running()`
 * names (the runtime's `currentDefinition`) as it aborts. Returns the listener's removal, for the run's end.
 */
export const timeoutFrames = (
  signal: AbortSignal,
  running: () => CurrentDefinition | undefined,
  scenario: TimeoutScenario,
) => {
  const listener = () => {
    try {
      const reason: unknown = signal.reason;
      const definition = running();
      if (
        !definition ||
        !isError(reason) ||
        !timeouts.has(String(Reflect.get(reason, "name")))
      ) {
        return;
      }
      const stack: unknown = Reflect.get(reason, "stack");
      Reflect.set(
        reason,
        "stack",
        withFrames(
          typeof stack === "string" ? stack : "",
          framesOf(definition, scenario),
        ),
      );
      Reflect.set(reason, "cause", timeoutCause(definition));
    } catch {
      // A reason that can't be read or written (frozen, a throwing getter): left as Vitest made it.
    }
  };
  signal.addEventListener("abort", listener, { once: true });
  return () => {
    signal.removeEventListener("abort", listener);
  };
};
