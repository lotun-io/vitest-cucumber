// Storybook: what main knows of each feature file a Storybook project lists as stories, built on
// its feature plans (`../../feature/plans.ts`) from what they give any caller: a feature's Vitest
// plan, its text, the support files.
// - `storybookPlanOf`: its Vitest plan and its stories module, linked by the support files'
//   Storybook steps to its stories file and each scenario's story, its title its stories file's
//   (`./storybookPlan.ts`; a stories file that writes none: Storybook's automatic one, which the
//   host gives, `autoTitleOf`);
// - `storybookIndexPlanOf`: its Storybook plan and its index entries (`./indexEntries.ts`);
// - `storybookSupportPlanOf`: what the project's support code is loaded with, the same for every
//   feature file.
// None throws: a feature that can't be linked has a `FailedPlan`, as one that can't be parsed.
//
// Its parts are cached with the feature plans' (`plans.cache`, `../../feature/planCache.ts`: one
// `clear()` for both): the Storybook steps (the support files' text), each stories file's
// stories, and the preview's tags (a story test's first: `./previewTags.ts`, where the host gives
// them, story tests). A plan is put together at each ask.
// Kept across `clear()`: which feature runs on which stories file, both ways (`links`,
// `./storiesLinks.ts`: the host's features map is written from them, `onLinkedFeaturesChanged` as
// they change), and what each feature's last plan read (`reads`, `./planReads.ts`: the Storybook
// steps, where they are if it failed, its stories file's stories, the others' labels, who's on
// its stories file).
//
// A file event of a watching host (`onFileChange`: the one call a host makes, the feature plans
// told first here, so their answers are fresh): each part the file may change that a plan read is
// made again and compared with what was made before (`changed`), and the features whose plans
// read one that's another are what it gives back for the host to make again (their stories module
// is made from their stories file, the Storybook steps and the others' labels too, which nothing
// else follows), with the feature plans' answer (whether the support files' list is another). So
// a file saved as it was, only touched, or edited where no plan reads it (a comment in a stories
// file, a plain step that moves no Storybook step), changes nothing. What shows a feature's text
// (`storybook dev`'s features map) is its host's to follow: it's made again and compared there
// (`../preset/featuresModule.ts`).
// One ask doesn't wait for the host: Storybook's indexer's, which its own watcher may bring
// before the file's event, so its feature file is taken as changed first.
//
// Two feature files on one stories file with the same label (`Feature: Login`) would share their
// title and ids in Storybook: refused (the user's call, 2026-11-20), the feature's link error
// naming the other, checked against the features on its stories file linked so far (Storybook's
// index links every one; a run of some files sees theirs). A feature's label is kept as the
// others' plans read it: another at its event, the feature deleted, or on another stories file,
// the others that read it, or are on its stories file, old and new, are made again (the error is
// theirs to drop, or to have).
import type { GherkinDocument } from "@cucumber/messages";
import { existsSync } from "node:fs";
import { sanitize } from "storybook/internal/csf";
import type { RunOptions } from "../../../types/feature.ts";
import { slash } from "../../../utils/slash.ts";
import { isFeatureFile } from "../../feature/featureFile.ts";
import {
  failedPlan,
  type FailedPlan,
  type FeaturePlans,
  type FileChange,
  type VitestPlan,
} from "../../feature/plans.ts";
import { featureLinksOf } from "./featureLinks.ts";
import { featureLabelOf } from "./featureStories.ts";
import {
  indexEntriesOf,
  type IndexInput,
  type MakeTitle,
} from "./indexEntries.ts";
import type { SameLabel } from "./linkedFeature.ts";
import { createPlanReads, readKey } from "./planReads.ts";
import type { PreviewTags } from "./previewTags.ts";
import {
  readStoriesFile,
  storiesByText,
  type StoriesOf,
} from "./storiesFile.ts";
import { createStoriesLinks } from "./storiesLinks.ts";
import type { AutoTitleOf } from "./storiesTitle.ts";
import { storybookPlanFrom } from "./storybookPlan.ts";
import { scansByText, storybookStepsOfFiles } from "./supportSteps.ts";

/** What a project's support code is loaded with: every feature file's the same. */
export interface StorybookSupportPlan {
  /** The run's options, from the user's configuration. */
  options: RunOptions;
  /** The support files, in order. */
  supportFiles: string[];
}

/** A feature file made for Storybook: its Vitest plan, its stories module. */
export interface StorybookPlan extends VitestPlan {
  /** Its stories module: its code, its title (its stories file's, then its label), each story's own title by export. */
  stories: {
    code: string;
    title: string;
    titles: Record<string, string>;
  };
}

/** A feature file indexed for Storybook: its Storybook plan, and its index entries. */
interface StorybookIndexPlan extends StorybookPlan {
  /** Its index entries (`./indexEntries.ts`). */
  indexEntries: IndexInput[];
}

/** What a file's event leaves for a Storybook host to do. */
interface StorybookFileChanged {
  /** Whether the support files' list is another (the feature plans' answer): what was made with the old one is out of date. */
  supportFilesChanged: boolean;
  /** The feature files to take as changed, so their modules are made again. */
  staleFeatures: string[];
}

/** A feature file's label (`Feature: <name>`) and its `Feature:` line: what another's error names. */
interface FeatureLabel {
  label: string;
  line: number;
}

/** Feature file `file`'s label and line, from its Gherkin `document`. */
const labelOf = (document: GherkinDocument, file: string): FeatureLabel => ({
  label: featureLabelOf(document, file),
  line: document.feature?.location.line ?? 1,
});

/**
 * The Storybook plans of the project at `root`, on its feature `plans` (the run's options
 * theirs), with Storybook's automatic titles (`autoTitleOf`).
 */
export const createStorybookPlans = ({
  plans,
  root,
  autoTitleOf,
  previewTags,
  onLinkedFeaturesChanged = () => undefined,
}: {
  plans: Pick<
    FeaturePlans,
    "vitestPlanOf" | "supportFiles" | "options" | "onFileChange" | "cache"
  >;
  root: () => string;
  /** Storybook's automatic title of a stories file (`./storiesTitle.ts`): the host knows its `stories`. */
  autoTitleOf: AutoTitleOf;
  /**
   * The project's preview's tags, its tests' first (`./previewTags.ts`): the host that runs the
   * tests gives them (story tests); none without.
   */
  previewTags?: PreviewTags;
  /**
   * Which feature file runs on which stories file changed (`links`): the host makes again what
   * it wrote from them (`storybook dev`'s features map). They change as a plan is made, not
   * only at a file's event.
   */
  onLinkedFeaturesChanged?: () => void;
}) => {
  type StoriesFile = Awaited<ReturnType<typeof readStoriesFile>>;

  // What a file's text alone decides (`../../utils/fileCache.ts`): not cleared.
  /** Each support file's scan for the Storybook steps, by its text. */
  const scans = plans.cache.keep(scansByText());
  /** Each stories file's stories, by its text. */
  const storiesRead = plans.cache.keep(storiesByText());

  // The parts, as read from disk.
  /** The Storybook steps of the support files (each file read). */
  const steps = plans.cache.single({
    make: async () =>
      storybookStepsOfFiles(await plans.supportFiles(), root(), scans),
    same: (a, b) => a.expressions.join("\n") === b.expressions.join("\n"),
  });
  /**
   * Where the Storybook steps are (`file:line`, theirs and the scan's errors'), compared apart
   * from their expressions: steps that only moved change only a failed plan's error.
   */
  const stepPlaces = plans.cache.single({
    make: async () => (await steps()).places,
    same: (a, b) => a.join("\n") === b.join("\n"),
  });
  /** Each stories file read: another only if its stories are (a comment edited: the same). */
  const stories = plans.cache.of<StoriesFile>({
    same: (a, b) => JSON.stringify(a.stories) === JSON.stringify(b.stories),
  });
  /** The preview's tags (none without a preview to read). */
  const preview = plans.cache.single({
    make: async () => (previewTags ? previewTags.read() : []),
    same: (a, b) => a.join("\n") === b.join("\n"),
  });
  /** Which feature file runs on which stories file, both ways (their paths with `/`). */
  const links = plans.cache.keep(createStoriesLinks(onLinkedFeaturesChanged));
  /**
   * What each Storybook feature file's last plan was made from (`./planReads.ts`: with `/`),
   * which a file's event looks up. Kept across `clear()`, as what their hosts hold is.
   */
  const reads = plans.cache.keep(createPlanReads());
  /**
   * Each Storybook feature file's label (`Feature: <name>`), as it was first read: kept until the
   * file's own event (`onFileChange`, which compares it) or the cache's clearing.
   */
  const labels = plans.cache.of<FeatureLabel>({
    same: (a, b) => a.label === b.label && a.line === b.line,
  });

  /** Reads feature file `file`'s label (its plan's error, if it fails). */
  const readLabel = (file: string) => async () => {
    const plan = await plans.vitestPlanOf(file);
    if ("error" in plan) {
      throw plan.error;
    }
    return labelOf(plan.gherkin.document, file);
  };
  /** The other feature files on feature file `feature`'s stories file (with `/`), as linked so far. */
  const othersOf = (feature: string) => {
    const storiesFile = links.storiesFileOf(feature);
    return storiesFile === undefined
      ? []
      : links.featuresOf(storiesFile).filter((other) => other !== feature);
  };
  /**
   * The other feature files on `feature`'s stories file whose labels have its `label`'s id (one
   * title before both: Storybook's `sanitize`, case and punctuation dropped), by path (one
   * failing: none).
   */
  const sameLabelOf = async (
    feature: string,
    label: string,
    read: Set<string>,
  ): Promise<SameLabel[]> => {
    const others = othersOf(feature);
    for (const other of others) {
      read.add(readKey.label(other));
    }
    const theirs = await Promise.all(
      others.map((other) =>
        labels(other, readLabel(other)).catch(() => undefined),
      ),
    );
    const id = sanitize(label);
    return others
      .flatMap((file, index) => {
        const other = theirs[index];
        return other !== undefined && sanitize(other.label) === id
          ? [{ file, ...other }]
          : [];
      })
      .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  };

  /** Stories file `file`'s stories, as Storybook reads them. */
  const storiesOf = async (file: string): Promise<StoriesOf> =>
    (
      await stories(slash(file), () =>
        readStoriesFile(slash(file), storiesRead),
      )
    ).stories;

  /**
   * Feature file `file` linked: its Vitest plan, the Storybook steps, its links; the stories file
   * it names noted (none if its plan fails), whether it exists or not: an event of that file
   * concerns it. What it read is added to `read`.
   */
  const linkOf = async (
    file: string,
    read: Set<string> = new Set(),
  ): Promise<
    | { plan: FailedPlan }
    | {
        plan: VitestPlan;
        by: Awaited<ReturnType<typeof steps>>;
        linked: ReturnType<typeof featureLinksOf>;
      }
  > => {
    const plan = await plans.vitestPlanOf(file);
    if ("error" in plan) {
      links.link(slash(file));
      return { plan };
    }
    const by = await steps();
    read.add(readKey.steps);
    // Made with these steps: a later event compares their places with these.
    await stepPlaces();
    const linked = featureLinksOf({
      feature: file,
      uri: plan.uri,
      root: root(),
      steps: by,
      ...plan.gherkin,
    });
    const named = linked.named === undefined ? undefined : slash(linked.named);
    links.link(slash(file), named);
    if (named !== undefined) {
      read.add(readKey.stories(named));
      read.add(readKey.on(named));
    }
    return { plan, by, linked };
  };

  /** Feature file `file`'s Storybook plan, what it read added to `read`. */
  const makeStorybookPlan = async (
    file: string,
    read: Set<string>,
  ): Promise<StorybookPlan | FailedPlan> => {
    const made = await linkOf(file, read);
    if (!("linked" in made)) {
      return made.plan;
    }
    const { plan, by, linked } = made;
    const own = labelOf(plan.gherkin.document, file);
    const { label } = own;
    // Kept for the others on its stories file. One that failed (the file broken) isn't kept, but
    // the file's event still compares with it, so the others are made stale (a failed label is
    // another): this plan is made from its own text, whichever comes first (Storybook's indexer
    // may ask before the plugin's watcher tells it).
    await labels(slash(file), async () => own).catch(() => undefined);
    // Read before it's used: a preview that can't be read is read again at its event.
    if (previewTags) {
      read.add(readKey.preview);
    }
    return storybookPlanFrom({
      feature: file,
      plan,
      linked,
      label,
      sameLabel: await sameLabelOf(slash(file), label, read),
      stepErrors: by.errors,
      root: root(),
      storiesOf,
      // A title that can't be read (Storybook's `stories` patterns) may be by the next event.
      autoTitleOf: async (storiesFile) => {
        try {
          return await autoTitleOf(storiesFile);
        } catch (error) {
          read.add(readKey.titles);
          throw error;
        }
      },
      previewTags: await preview(),
    });
  };
  /** Feature file `file`'s Storybook plan, what it was made from recorded (`reads`). */
  const storybookOf = async (file: string) => {
    const read = new Set<string>();
    const plan = await makeStorybookPlan(file, read).catch(failedPlan);
    // A failed plan's error may show where the Storybook steps are.
    if ("error" in plan) {
      read.add(readKey.places);
    }
    reads.record(slash(file), read);
    return plan;
  };

  return {
    /** Feature file `file` made for Storybook: its stories module, or what stops it. */
    storybookPlanOf: (file: string): Promise<StorybookPlan | FailedPlan> =>
      storybookOf(file),
    /**
     * Feature file `file` indexed for Storybook: its Storybook plan and its index entries, with
     * `makeTitle` (Storybook's, as it gives it to its indexer). Storybook indexes a changed
     * feature file by its own watcher, which nothing orders with the host's: this ask may come
     * before the file's event. So the feature plans take the file as changed first (Storybook
     * asks once, and again only as the file changes).
     */
    storybookIndexPlanOf: async (
      file: string,
      makeTitle: MakeTitle,
    ): Promise<StorybookIndexPlan | FailedPlan> => {
      try {
        await plans.onFileChange("change", file);
        const plan = await storybookOf(file);
        return "error" in plan
          ? plan
          : {
              ...plan,
              indexEntries: await indexEntriesOf({
                fileName: file,
                stories: plan.stories,
                makeTitle,
              }),
            };
      } catch (error) {
        return failedPlan(error);
      }
    },
    /**
     * What the project's support code is loaded with (Storybook's preview's support module:
     * `../preset/supportModule.ts`), or why it can't be (the support files can't be listed).
     */
    storybookSupportPlanOf: async (): Promise<
      StorybookSupportPlan | FailedPlan
    > => {
      try {
        return {
          options: plans.options,
          supportFiles: await plans.supportFiles(),
        };
      } catch (error) {
        return failedPlan(error, "the support files can't be listed");
      }
    },
    /**
     * The host's watcher reports `file` added, changed or deleted (`type`): the feature plans
     * are told first, here (`supportFilesChanged` is their answer). What it may have changed of
     * what plans read is read again and compared (`changed`), and `staleFeatures` has the
     * features whose plans read a part that's another (`reads`, `./planReads.ts`):
     * - a feature file: its label (`label:`), and the stories files it's on, the one it named and
     *   the one it names now, if they differ or it's deleted (`on:`; deleted, it's forgotten). Its
     *   own module is its host's.
     * - a stories file a plan read (whether it exists or not): its stories (`stories:`).
     * - a support file (whatever its event: an editor may save one as a delete, then an add),
     *   or the support files' list another: the Storybook steps' expressions (`steps`) and where
     *   they are (`places`).
     * - the preview, if a plan read its tags: its tags (`preview`).
     * - any file: Storybook's automatic titles, if a plan failed to read them (`titles`).
     */
    onFileChange: async (
      type: FileChange,
      file: string,
    ): Promise<StorybookFileChanged> => {
      const { supportFilesChanged } = await plans.onFileChange(type, file);
      const id = slash(file);
      /** The keys of what plans read that this event changed. */
      const changed: string[] = [];
      if (isFeatureFile(id)) {
        const before = links.storiesFileOf(id);
        if (type === "unlink") {
          links.unlink(id);
          labels.drop(id);
          reads.forget(id);
          changed.push(readKey.label(id));
        } else {
          if (await labels.changed(id, readLabel(id))) {
            changed.push(readKey.label(id));
          }
          // Linked again now, from its new text: where it is, for the others' plans.
          await linkOf(file).catch(() => undefined);
        }
        const after = links.storiesFileOf(id);
        if (after !== before) {
          for (const storiesFile of [before, after]) {
            if (storiesFile !== undefined) {
              changed.push(readKey.on(storiesFile));
            }
          }
        }
      } else {
        // A stories file a plan read: read again (deleted: another, a failure).
        if (reads.isRead(readKey.stories(id))) {
          if (
            await stories.changed(id, () => readStoriesFile(id, storiesRead))
          ) {
            changed.push(readKey.stories(id));
          }
        } else {
          stories.drop(id);
        }
        if (type === "unlink") {
          storiesRead.drop(id);
          scans.drop(id);
        }
        if (
          previewTags?.isPreview(id) &&
          reads.isRead(readKey.preview) &&
          (await preview.changed().catch(() => true))
        ) {
          changed.push(readKey.preview);
        }
        if (supportFilesChanged || (await plans.supportFiles()).includes(id)) {
          if (await steps.changed()) {
            changed.push(readKey.steps);
          }
          // Compared whatever the expressions: what the next event compares with.
          if (await stepPlaces.changed()) {
            changed.push(readKey.places);
          }
        }
      }
      // Storybook's automatic titles, if a plan couldn't read them: read again at any event.
      if (reads.isRead(readKey.titles)) {
        changed.push(readKey.titles);
      }
      const stale = reads
        .readersOf(changed)
        .filter((feature) => feature !== id);
      // Deleted since: forgotten, its host's own to drop.
      for (const feature of stale.filter((feature) => !existsSync(feature))) {
        links.unlink(feature);
        reads.forget(feature);
      }
      return { supportFilesChanged, staleFeatures: stale.filter(links.has) };
    },
    /** Which Storybook feature file runs on which stories file, both ways: the features map's. */
    links,
  };
};
