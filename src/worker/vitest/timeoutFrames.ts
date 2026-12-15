// A scenario's timeout at what was running: as its test's signal aborts with Vitest's timeout
// (`TestTimeoutError`, `HookTimeoutError`, told by name), the step or hook the runtime is running
// (`runtime.currentDefinition()`) put first in that error's stack, the error Vitest then reports: a
// step's or step hook's Gherkin line and its definition's frame, a Before or After hook's
// definition's frame alone (`../errors/stacks.ts`' `withFrames`). So Vitest's code frame is the
// step's or hook's, not `featureTest(…)`'s (where Vitest declared the test: its timeout's stack);
// `core/plugin/frames.ts` cuts the plugin's frames below them. Its message and `cause` untouched
// (the user's call, 2026-12-15); any other reason (a cancelled run, Storybook's own) left as it is,
// one that can't be read or written too. The listener is synchronous, added before the run starts:
// Vitest rejects the test with that error right after it aborts the signal. Vitest's hosts only.
import type { GherkinDocument, Location } from "@cucumber/messages";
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

/**
 * `running`'s frames, in order: its Gherkin step's line (a step's, a step hook's), then its
 * definition's (`definitionFrame`); none it has no place for.
 */
const framesOf = (
  running: CurrentDefinition,
  scenario: TimeoutScenario,
): (StepFrame | CallFrame)[] => {
  const { uri, location } =
    running.kind === "Step"
      ? running.stepDefinition.sourceReference
      : "hook" in running
        ? running.hook.sourceReference
        : running.sourceReference;
  const definition =
    uri === undefined || !location
      ? []
      : [definitionFrame(scenario, uri, location)];
  if (!("pickleStep" in running)) {
    return definition;
  }
  const line = stepLocations(scenario.document).get(
    running.pickleStep.astNodeIds[0] ?? "",
  );
  return [...(line ? [stepFrame(scenario, line)] : []), ...definition];
};

/**
 * Listens to `signal` for Vitest's timeout, its error's stack given what `running()` names (the
 * runtime's `currentDefinition`) as it aborts. Returns the listener's removal, for the run's end.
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
    } catch {
      // A reason that can't be read or written (frozen, a throwing getter): left as Vitest made it.
    }
  };
  signal.addEventListener("abort", listener, { once: true });
  return () => {
    signal.removeEventListener("abort", listener);
  };
};
