// A transform of a feature's links as its Storybook steps give them, before they're checked
// (`./featureLinks.ts`): this repository's own only, never a user's (no entry exports it, no option
// sets it). Its Storybook projects set it by path: the root `features/`
// (`storybook/suite/.storybook/main.ts`, `storybook/.storybook/main.ts`) and the e2e cases
// (`e2e/features/support/harness.ts`) run in story tests as written, without the Storybook steps,
// on the stories file it gives them. A module variable: whoever sets it reaches the copy
// Storybook's loader loads (there is one copy). Main only.
import type { Pickle } from "@lotun/vitest-cucumber/@cucumber/messages";

/** A scenario (or an Outline row: a pickle) as its Storybook steps link it, unchecked. */
export interface ReadScenario {
  pickle: Pickle;
  /** The pickle's line. */
  line: number;
  /** Whether one of its steps matched two Storybook steps (its links then aren't read). */
  ambiguous: boolean;
  /** Its stories file steps: the file each names, as written, and the step's line. */
  storiesFiles: { file: string; line: number }[];
  /** Its story steps: the export each names, and the step's line. */
  stories: { exportName: string; unmounted: boolean; line: number }[];
}

/** The feature whose scenarios a transform is given. */
export interface ReadFeature {
  /** Its path from the project's root. */
  uri: string;
  /** Its `Feature:` line. */
  featureLine: number;
}

export type LinksTransform = (
  scenarios: readonly ReadScenario[],
  feature: ReadFeature,
) => readonly ReadScenario[];

let current: LinksTransform | undefined;

/** Sets the transform (none: links as written). */
export const setLinksTransform = (transform: LinksTransform | undefined) => {
  current = transform;
};

/** `scenarios` transformed, if a transform is set. */
export const transformLinks: LinksTransform = (scenarios, feature) =>
  current?.(scenarios, feature) ?? scenarios;

/**
 * A transform linking a feature that names no stories file and no story to `storiesFile` (from
 * the project's root), each scenario to its story `story`; a feature naming either, as written.
 */
export const defaultLinks =
  (storiesFile: string, story: string): LinksTransform =>
  (scenarios, { featureLine }) =>
    scenarios.some(
      ({ storiesFiles, stories }) =>
        storiesFiles.length > 0 || stories.length > 0,
    )
      ? scenarios
      : scenarios.map((scenario) => ({
          ...scenario,
          storiesFiles: [{ file: storiesFile, line: featureLine }],
          stories: [
            { exportName: story, unmounted: false, line: scenario.line },
          ],
        }));
