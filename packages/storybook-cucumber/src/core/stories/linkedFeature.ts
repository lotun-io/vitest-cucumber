// Storybook: a feature file, linked to its stories file
// (`docs/content/developers/storybook/stories.mdx`): its scenarios linked (`./featureLinks.ts`, by the support files' Storybook
// steps: `./supportSteps.ts`), each linked story checked here against the stories file's stories
// as Storybook reads them (`./storiesFile.ts`: by the project's indexers, CSF, Svelte CSF, …), and
// its stories file's title taken, as Storybook titles it (`./storiesTitle.ts`). A feature file a
// Storybook project lists as stories must run on a stories file that is one of Storybook's stories
// too (a `stories` pattern matches it: the user's stories, tested by their features; its own
// docs page, where the docs block lists them), and a label whose id no other feature on it has
// (two would share their stories' ids in Storybook: Storybook's ids ignore case and punctuation).
// The feature's module (its scenarios as stories, its stories file's meta, its title) is made
// from this, or it's stopped by every error in its links, which are the feature file's. Main only.
import path from "node:path";
import { slash } from "../../utils/slash.ts";
import { sanitize } from "../storybook.ts";
import { type Located, withoutFrames } from "../utils/errors.ts";
import type { FeatureLinks, ScenarioLink } from "./featureLinks.ts";
import type { FeaturePlaces } from "./featurePlaces.ts";
import type { StoriesOf } from "./storiesFile.ts";
import type { TitleOf } from "./storiesTitle.ts";

/** A feature file linked to its stories file, or every error that stops it. */
export type LinkedFeature =
  | {
      /** Its stories file, and its stories as Storybook reads them. */
      storiesFile: string;
      stories: StoriesOf;
      /** Its stories file's title (the one written, else Storybook's automatic one). */
      title: string;
      /** Its scenarios, each on its story. */
      links: ScenarioLink[];
    }
  | { errors: Located[] };

/** Another feature file on the same stories file whose label gives the same id: its path, its label, its place. */
export interface SameLabel {
  file: string;
  label: string;
  /** Its `Feature:` line and column. */
  line: number;
  column: number;
}

/**
 * A linked feature file (`places`, its places: each error's;
 * `linked`, its links: `./featureLinks.ts`'s,
 * unless a Storybook step has an error of its own, `stepErrors`: those alone), checked against its stories file's stories
 * as Storybook reads them (`storiesOf`): its stories file, its stories, its title (the stories
 * file's as Storybook titles it, `titleOf`) and the scenarios that run on them;
 * or every error in its links, these among them: it has no stories file, or another feature on
 * its stories file has a label with its `label`'s id (`sameLabel`: those that do, linked so far;
 * the error names the id, Storybook's `sanitize`).
 */
export const linkedFeatureOf = async ({
  featureLine,
  places: { positionOf, placeOf },
  root,
  linked,
  stepErrors,
  label,
  sameLabel,
  titleOf,
  storiesOf,
}: {
  /** Its `Feature:` line. */
  featureLine: number;
  places: FeaturePlaces;
  root: string;
  linked: FeatureLinks;
  stepErrors: readonly Located[];
  /** The feature's label (`Feature: <name>`). */
  label: string;
  /** The other feature files on its stories file whose labels give its id (by path). */
  sameLabel: readonly SameLabel[];
  titleOf: TitleOf;
  storiesOf: (file: string) => Promise<StoriesOf>;
}): Promise<LinkedFeature> => {
  // A Storybook step is missing: what the feature's steps name can't be told, its links' errors may be false.
  if (stepErrors.length > 0) {
    return { errors: [...stepErrors] };
  }
  const { errors, storiesFile, written, links } = linked;
  if (!storiesFile || written === undefined) {
    // Its links' errors say why it has none (none named, one that doesn't exist, two).
    return { errors };
  }
  const storiesUri = slash(path.relative(root, storiesFile));
  /**
   * Its label's id taken on its stories file (titled `title`, if it has one): the last of its
   * errors, the id named (the other labels too, those written otherwise).
   */
  const takenOf = (title?: string): Located[] => {
    if (sameLabel.length === 0) {
      return [];
    }
    const theirs = [...new Set(sameLabel.map((other) => other.label))];
    const details = [
      ...(title === undefined
        ? []
        : [`story id "${sanitize(`${title}/${label}`)}"`]),
      ...(theirs.some((other) => other !== label)
        ? ["Storybook's ids ignore case and punctuation"]
        : []),
    ];
    return [
      {
        message: `${storiesUri} already has a feature named ${theirs.map((other) => `"${other}"`).join(" and ")}, rename one of them${details.length > 0 ? ` (${details.join(", ")})` : ""}`,
        places: [
          ...sameLabel.map(({ file, label: theirLabel, line, column }) => ({
            what: theirLabel,
            position: { file, line, column },
          })),
          placeOf(featureLine),
        ],
      },
    ];
  };
  /** Stopped: its links' errors, `more` of its stories file's, its label's. */
  const stopped = (
    title: string | undefined,
    ...more: Located[]
  ): LinkedFeature => ({
    errors: [...errors, ...more, ...takenOf(title)],
  });
  /** Where the feature names its stories file: its stories file step's. */
  const at = positionOf(linked.storiesLine ?? featureLine);
  // A file that isn't a stories file (a step naming a component, a folder), or a broken one: the
  // feature's error, the reader's own its cause (an indexer's, Node's: no feature named), without
  // its frames (the place is the step's).
  let stories;
  try {
    stories = await storiesOf(slash(storiesFile));
  } catch (error) {
    return stopped(undefined, {
      message: `the stories file "${written}" can't be read`,
      at,
      cause: withoutFrames(error),
    });
  }
  // The title its scenarios are listed under: the stories file's, as Storybook titles it (its
  // pattern's `titlePrefix` included; the feature file's own pattern's never applies). None: no
  // `stories` pattern matches it, it isn't one of Storybook's stories.
  const title = await titleOf(slash(storiesFile), stories.title);
  const known = new Set(stories.exports);
  /** What its stories file lacks: a place among Storybook's stories, each story a scenario names. */
  const missing: Located[] = [
    ...(title === undefined
      ? [
          {
            message: `${storiesUri} isn't one of Storybook's stories, match it with a pattern in Storybook's "stories"`,
            at,
          },
        ]
      : []),
    ...links.flatMap(({ exportName, storyLine }) =>
      !known.has(exportName)
        ? [
            {
              message: `${storiesUri} has no story "${exportName}" (it has ${stories.exports.join(", ") || "none"})`,
              at: positionOf(storyLine),
            },
          ]
        : [],
    ),
  ];
  if (
    title === undefined ||
    errors.length + missing.length + sameLabel.length > 0
  ) {
    return stopped(title, ...missing);
  }
  return { storiesFile, stories, title, links };
};
