// A scenario story's `play` (`./feature.ts`'s `scenarioPlay`), marked as one, with what it was made
// of (its pickle's line, unmounted or not): its story test is collected by that line and run as the
// feature file's scenario's, each run of it on a play of its own, made of the same
// (`./vitest/cucumberTests.ts`).
// Browser-safe.

/** The scenario a play plays: its line (its pickle's), and whether its steps mount its story. */
export interface PlayedScenario {
  line: number;
  unmounted: boolean;
}

/** Each scenario story's `play`, and the scenario it plays. */
const scenarios = new WeakMap<object, PlayedScenario>();

/** `play`, marked as playing `scenario`. */
export const markScenario = <Play extends object>(
  play: Play,
  scenario: PlayedScenario,
): Play => {
  scenarios.set(play, scenario);
  return play;
};

/** The scenario `play` plays, if it plays one. */
export const scenarioOf = (play: unknown): PlayedScenario | undefined =>
  typeof play === "function" ? scenarios.get(play) : undefined;
