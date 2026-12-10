// Storybook: which story each scenario of a feature file runs on, from its Storybook steps
// (`./storybookSteps.ts`; `notes/storybook.md`, "Scenarios as tests of stories"); the user's calls,
// 2026-11-27: nothing taken for granted (no stories file found next to the feature, no story
// meaning the meta). Each scenario (or Outline row: a pickle, its Backgrounds' steps included)
// names its stories file and its story, once each. A feature file has one stories file step, so
// it's written in its Background (it reaches each scenario), naming its stories file from the
// project's root, or from the feature file's folder with `./` or `../`: a feature runs on one (its
// module, which Storybook indexes and tests, has one meta: the stories file's). The story is one of
// the stories file's, or `default` (no story can be named so), its meta (its component, args,
// decorators), mounted or not; scenarios may name others. A scenario without steps of its own gets
// no Background steps, so it names neither: an error.
// What can be checked from the feature file and the file system is checked here (the export, against
// the stories file's stories: `./linkedFeature.ts`).
import type { GherkinDocument, Pickle } from "@cucumber/messages";
import { readTagsOf } from "@lotun/vitest-cucumber/internal/core";
import { existsSync } from "node:fs";
import path from "node:path";
import { slash } from "../../utils/slash.ts";
import type { Located } from "../utils/errors.ts";
import { type FeaturePlaces, featurePlacesOf } from "./featurePlaces.ts";
import { type ReadScenario, transformLinks } from "./linksTransform.ts";
import type { StorybookSteps } from "./storybookSteps.ts";

/** A scenario (or an Outline row) that runs on a story. */
export interface ScenarioLink {
  /** The pickle's line (a scenario's, or an Outline row's). */
  line: number;
  name: string;
  /** Its tags as written, read (`readTagsOf`): a removal `!<name>`. */
  tags: string[];
  /** The story's export, or none: the meta (the story `default`). */
  exportName?: string;
  /** Whether the scenario mounts the story itself. */
  unmounted: boolean;
  /** The story step's line (the error messages'). */
  storyLine: number;
}

/** The story a Storybook step names for the meta (its export: no story can be named so). */
const metaStory = "default";

/** Each step's line in `document`, by its id (Backgrounds', scenarios', rules'). */
const stepLines = (document: GherkinDocument) => {
  const lines = new Map<string, number>();
  const add = (
    steps: readonly { id: string; location: { line: number } }[],
  ) => {
    for (const { id, location } of steps) {
      lines.set(id, location.line);
    }
  };
  for (const child of document.feature?.children ?? []) {
    add(child.background?.steps ?? []);
    add(child.scenario?.steps ?? []);
    for (const ruleChild of child.rule?.children ?? []) {
      add(ruleChild.background?.steps ?? []);
      add(ruleChild.scenario?.steps ?? []);
    }
  }
  return lines;
};

/**
 * The scenarios of feature file `feature` (`uri`, its path from `root`; its Gherkin `document` and
 * `pickles`) that run on a story, by `steps`, and the errors in their links, each at its place in
 * the feature (`./featurePlaces.ts`), a step's matching definitions at theirs: its stories file
 * (one that exists; `named`, the one it names, whether it exists or not: what a watcher's event on
 * it concerns), the line naming it, each scenario's story.
 */
export const featureLinksOf = ({
  feature,
  uri,
  root,
  document,
  pickles,
  steps,
}: {
  feature: string;
  uri: string;
  root: string;
  document: GherkinDocument;
  pickles: readonly Pickle[];
  steps: StorybookSteps;
}) => {
  const errors: Located[] = [];
  const lines = stepLines(document);
  const places = featurePlacesOf(feature, document);
  const { positionOf, placeOf } = places;
  /** Each pickle's Storybook steps, as written. */
  const read: ReadScenario[] = pickles.map((pickle) => {
    const line = pickle.location?.line ?? 0;
    const scenario: ReadScenario = {
      pickle,
      line,
      ambiguous: false,
      storiesFiles: [],
      stories: [],
    };
    for (const step of pickle.steps) {
      const stepLine = lines.get(step.astNodeIds[0] ?? "") ?? line;
      const matches = steps.match(step.text);
      if (matches.length > 1) {
        errors.push({
          message: `the step "${step.text}" matches ${String(matches.length)} Storybook steps, word them so it matches one`,
          places: [...matches.map(({ place }) => place), placeOf(stepLine)],
        });
        scenario.ambiguous = true;
        continue;
      }
      const [match] = matches;
      if (match?.exportName !== undefined) {
        scenario.stories.push({
          exportName: match.exportName,
          unmounted: match.unmounted,
          line: stepLine,
        });
      }
      if (match?.storiesFile !== undefined) {
        scenario.storiesFiles.push({ file: match.storiesFile, line: stepLine });
      }
    }
    return scenario;
  });
  /** The stories file steps, by line (an Outline's step: each row's file). */
  const storiesSteps = new Map<number, Set<string>>();
  /** Each pickle's story step. */
  const linked: {
    pickle: Pickle;
    line: number;
    storyStep: ReadScenario["stories"][number];
  }[] = [];
  /** The pickles that miss the stories file step, the story step or both (their messages after). */
  const lacking: {
    scenario: string;
    line: number;
    stories: boolean;
    story: boolean;
    steps: boolean;
  }[] = [];
  // The repository's own transform first (`./linksTransform.ts`), then what's checked.
  for (const {
    pickle,
    line,
    ambiguous,
    storiesFiles,
    stories: story,
  } of transformLinks(read, {
    uri,
    featureLine: document.feature?.location.line ?? 1,
  })) {
    for (const { file, line: stepLine } of storiesFiles) {
      const files = storiesSteps.get(stepLine) ?? new Set();
      storiesSteps.set(stepLine, files.add(file));
    }
    if (ambiguous) {
      continue;
    }
    const scenario = `the scenario "${pickle.name}"`;
    const [storyStep] = story;
    if (story.length > 1) {
      errors.push({
        message: `${scenario} names ${String(story.length)} stories, keep one story step (the Background's steps count too)`,
        places: [...story.map((step) => placeOf(step.line)), placeOf(line)],
      });
    }
    if (storiesFiles.length === 0 || !storyStep) {
      lacking.push({
        scenario,
        line,
        stories: storiesFiles.length === 0,
        story: !storyStep,
        steps: pickle.steps.length > 0,
      });
    } else if (story.length === 1) {
      linked.push({ pickle, line, storyStep });
    }
  }
  // A scenario that doesn't name both (without any stories file step: the feature's error, below).
  for (const { scenario, line, stories, story, steps: hasSteps } of lacking) {
    const noFile = stories && storiesSteps.size > 0;
    const message = !hasSteps
      ? `${scenario} has no steps, give it a story step (a Background's steps only reach a scenario with steps)`
      : noFile && story
        ? `${scenario} names no stories file and no story, move the stories file step to the feature's Background and add a story step`
        : noFile
          ? `${scenario} names no stories file, move the stories file step to the feature's Background`
          : story
            ? `${scenario} names no story, add a story step (a story of the stories file, or "${metaStory}" for its meta)`
            : undefined;
    if (message !== undefined && (noFile || story)) {
      errors.push({ message, at: positionOf(line) });
    }
  }
  // Its stories file: one step naming it, once.
  const named =
    pickles.length === 0
      ? // No scenario: no pickle has the Background's steps, none names a stories file.
        {
          error: {
            message:
              "the feature has no scenarios, add one (each scenario is a story)",
            at: positionOf(document.feature?.location.line ?? 1),
          },
        }
      : storiesFileOf({
          feature,
          root,
          featureLine: document.feature?.location.line ?? 1,
          storiesSteps,
          places,
        });
  if ("error" in named) {
    errors.push(named.error);
    return {
      named: undefined,
      storiesFile: undefined,
      storiesLine: undefined,
      links: [],
      errors,
    };
  }
  const exists = existsSync(named.file);
  if (!exists) {
    errors.push({
      message: `the stories file "${named.written}" doesn't exist (looked for ${slash(path.relative(root, named.file))})`,
      at: positionOf(named.line),
    });
  }
  const storiesFile = exists ? named.file : undefined;
  const links: ScenarioLink[] = storiesFile
    ? linked.map(({ pickle, line, storyStep }) => ({
        line,
        name: pickle.name,
        // As written, a removal kept (`!dev`): Storybook combines them with the story's own.
        tags: readTagsOf(document, pickle),
        unmounted: storyStep.unmounted,
        storyLine: storyStep.line,
        ...(storyStep.exportName !== undefined &&
          storyStep.exportName !== metaStory && {
            exportName: storyStep.exportName,
          }),
      }))
    : [];
  return {
    named: named.file,
    storiesFile,
    storiesLine: named.line,
    links,
    errors,
  };
};

/**
 * The stories file of feature file `feature` (from `root`) its stories file steps name
 * (`storiesSteps`: each step's line, the files it names), resolved; or why it has none: no step,
 * two, one naming two (an Outline's rows), a path that starts with `/` (each at its `places`).
 */
const storiesFileOf = ({
  feature,
  root,
  featureLine,
  storiesSteps,
  places: { positionOf, placeOf },
}: {
  feature: string;
  root: string;
  /** The `Feature:` line. */
  featureLine: number;
  storiesSteps: ReadonlyMap<number, ReadonlySet<string>>;
  places: FeaturePlaces;
}):
  | { file: string; written: string; line: number; relative: boolean }
  | { error: Located } => {
  if (storiesSteps.size === 0) {
    return {
      error: {
        message:
          "the feature names no stories file, add a stories file step to its Background",
        at: positionOf(featureLine),
      },
    };
  }
  const found = [...storiesSteps].sort(([a], [b]) => a - b);
  if (found.length > 1) {
    return {
      error: {
        message: `the feature has ${String(found.length)} stories file steps, keep one, in its Background`,
        places: found.map(([line]) => placeOf(line)),
      },
    };
  }
  const [[line, files] = [0, new Set<string>()]] = found;
  const [written = "", ...more] = files;
  if (more.length > 0) {
    return {
      error: {
        message: `the stories file step names ${String(files.size)} stories files (${[...files].join(", ")}), split the feature into one per stories file`,
        at: positionOf(line),
      },
    };
  }
  if (written.startsWith("/")) {
    return {
      error: {
        message: `the stories file "${written}" starts with "/", drop the "/" to start from the project's root, or start it with "./" or "../" from the feature's folder`,
        at: positionOf(line),
      },
    };
  }
  const relative = written.startsWith("./") || written.startsWith("../");
  const file = path.resolve(relative ? path.dirname(feature) : root, written);
  return { file, written, line, relative };
};

/** A feature file linked by the Storybook steps (`featureLinksOf`'s): its stories file, each scenario's story, its links' errors. */
export type FeatureLinks = ReturnType<typeof featureLinksOf>;
