// Storybook: what main knows of each feature file a Storybook project lists as stories, built on
// the plugin's feature plans (`@lotun/vitest-cucumber/internal/core`'s `FeaturePlans`: a feature's
// plan by its text, the support files; `./featurePlan.ts`).
// - `storybookPlanOf`: its plan and its stories module, linked by the support files'
//   Storybook steps to its stories file and each scenario's story, its title its stories file's
//   (`./storybookPlan.ts`: as Storybook titles it, which the host gives, `titleOf`);
// - `storybookIndexPlanOf`: its Storybook plan and its index entries (`./indexEntries.ts`).
// None throws: a feature that can't be linked has a `FailedPlan`, as one that can't be parsed.
//
// The cache. Its parts are cached with the feature plans' (`plans.cache`, the plugin's
// `core/feature/planCache.ts`: one `clear()` for both): the Storybook steps (the support files'
// text), each stories file's stories, and the preview's tags (a story test's first:
// `./previewTags.ts`, where the host gives them, story tests). A plan is put together at each ask.
// Kept across `clear()`: which feature runs on which stories file, both ways (`links`,
// `./storiesLinks.ts`: the host's features map is written from them, `onLinkedFeaturesChanged` as
// they change), and what each feature's last plan read (`reads`, `./planReads.ts`: the Storybook
// steps, where they are if it failed, its stories file's stories, the others' labels, who's on
// its stories file).
//
// A watching host's file event (`onFileChange`: the one call a host makes, the feature plans told
// first, by the host: their answer, whether the support files' list is another, given here). A
// feature file Storybook doesn't list (no `stories` pattern matches it) is none of its: its event
// links nothing. Each
// part the file may change that a plan read is made again and compared with what was made before
// (`changed`), and the features whose plans read one that's another are what it gives back for
// the host to make again (their stories module is made from their stories file, the Storybook
// steps and the others' labels too, which nothing else follows). So a file saved as it was, only
// touched, or edited where no plan reads it (a comment in a stories file, a plain step that moves
// no Storybook step), changes nothing. What shows a feature's text (`storybook dev`'s features
// map) is its host's to follow: it's made again and compared there
// (`../preset/featuresModule.ts`). One ask doesn't wait for the host: Storybook's indexer's, which
// its own watcher may bring before the file's event: a plan is made from the file's text as it is
// then (read at each ask).
//
// One label per stories file. Two feature files on one stories file with the same label
// (`Feature: Login`) would share their title and ids in Storybook: refused, the feature's link
// error naming the other, checked against the features on its stories file linked so far
// (Storybook's index links every one; a run of some files sees theirs). A feature's label is kept
// as the others' plans read it: another at its event, the feature deleted, or on another stories
// file, the others that read it, or are on its stories file, old and new, are made again (the
// error is theirs to drop, or to have). Main only.
import type { GherkinDocument } from "@lotun/vitest-cucumber/@cucumber/messages";
import type {
  FeaturePlans,
  FileChange,
} from "@lotun/vitest-cucumber/internal/core";
import { isFeatureFile } from "@lotun/vitest-cucumber/internal/core";
import { existsSync } from "node:fs";
import { slash } from "../../utils/slash.ts";
import { sanitize } from "../storybook.ts";
import { featureLinksOf } from "./featureLinks.ts";
import {
  failedPlan,
  type FailedPlan,
  type FeaturePlan,
  featurePlansOn,
} from "./featurePlan.ts";
import { featureLabelOf } from "./featureStories.ts";
import { indexEntriesOf, type IndexInput } from "./indexEntries.ts";
import type { SameLabel } from "./linkedFeature.ts";
import { createPlanReads, readKey } from "./planReads.ts";
import type { PreviewTags } from "./previewTags.ts";
import {
  readStoriesFile,
  storiesByText,
  type StoriesIndexers,
  type StoriesOf,
} from "./storiesFile.ts";
import { createStoriesLinks } from "./storiesLinks.ts";
import type { TitleOf } from "./storiesTitle.ts";
import { storybookPlanFrom } from "./storybookPlan.ts";
import { scansByText, storybookStepsOfFiles } from "./supportSteps.ts";

/** A scenario's, or Outline row's, story, as its test needs it. */
export interface PlannedStory {
  /** Its stories module's export. */
  exportName: string;
  id: string;
  /** Whether a step of its scenario renders the story, not Storybook. */
  unmounted: boolean;
  /** Its tags, as Storybook combines them. */
  tags: readonly string[];
}

/** A feature file made for Storybook: its plan (its tests' tags its stories'), its stories module. */
export interface StorybookPlan extends FeaturePlan {
  /**
   * Its stories module: its code, its title (its stories file's, then its label), each story's own
   * title by export; its stories file's meta's id, as Storybook's preview has it (its literal `id`,
   * else its title's: a docs page's `useOf("meta").preparedMeta.id`); each scenario's, or Outline
   * row's, story by its Gherkin line (its test's).
   */
  stories: {
    code: string;
    title: string;
    titles: Record<string, string>;
    storiesFileId: string;
    byLine: ReadonlyMap<number, PlannedStory>;
  };
}

/** A feature file indexed for Storybook: its Storybook plan, and its index entries. */
interface StorybookIndexPlan extends StorybookPlan {
  /** Its index entries (`./indexEntries.ts`). */
  indexEntries: IndexInput[];
}

/** A feature file's label (`Feature: <name>`) and its `Feature:` line and column: what another's error names. */
interface FeatureLabel {
  label: string;
  line: number;
  column: number;
}

/** Feature file `file`'s label and place, from its Gherkin `document`. */
const labelOf = (document: GherkinDocument, file: string): FeatureLabel => ({
  label: featureLabelOf(document, file),
  line: document.feature?.location.line ?? 1,
  column: document.feature?.location.column ?? 1,
});

/**
 * The Storybook plans of the project at `root`, on its feature `plans`, with Storybook's titles
 * (`titleOf`).
 */
export const createStorybookPlans = ({
  plans,
  root,
  titleOf,
  indexers,
  previewTags,
  onLinkedFeaturesChanged = () => undefined,
}: {
  plans: Pick<
    FeaturePlans,
    "uriOf" | "checkedPlanOf" | "supportFiles" | "cache"
  >;
  root: () => string;
  /** Storybook's automatic title of a stories file (`./storiesTitle.ts`): the host knows its `stories`. */
  titleOf: TitleOf;
  /** The indexers its stories files are read by (`./storiesFile.ts`): the host knows its presets. */
  indexers: StoriesIndexers;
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
  /** A feature file's plan (thrown if it fails), from its text if given, else from disk. */
  const featurePlanOf = featurePlansOn(plans);
  /** A feature file's plan, or what stops it. */
  const planOf = (file: string, content?: string) =>
    featurePlanOf(file, content).catch(failedPlan);
  /**
   * Whether feature file `file` is one of Storybook's stories: a `stories` pattern matches it
   * (Storybook's title of a file that writes none, `titleOf`, is none otherwise: Storybook's own
   * test, which refuses to index such a file). Patterns that can't be read: taken as one (the
   * plans' own asks fail then, at its title).
   */
  const isStorybookFeature = (file: string) =>
    titleOf(file).then(
      (title) => title !== undefined,
      () => true,
    );

  // What a file's text alone decides (the plugin's `fileCache`): not cleared.
  /** Each support file's scan for the Storybook steps, by its text. */
  const scans = scansByText();
  /** Each stories file's stories, by its text. */
  const storiesRead = storiesByText();

  // The parts, as read from disk.
  /** The Storybook steps of the support files (each file read). */
  const steps = plans.cache.single({
    make: async () => storybookStepsOfFiles(await plans.supportFiles(), scans),
    same: (a, b) => a.expressions.join("\n") === b.expressions.join("\n"),
  });
  /**
   * Where the Storybook steps are (`file:line:column`, theirs and the scan's errors'), compared apart
   * from their expressions: steps that only moved change only a failed plan's error.
   */
  const stepPlaces = plans.cache.single({
    make: async () => (await steps()).places,
    same: (a, b) => a.join("\n") === b.join("\n"),
  });
  /** Each stories file read: another only if its stories are (a comment edited: the same). */
  const stories = plans.cache.of<StoriesOf>({
    same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  /** The preview's tags (none without a preview to read). */
  const preview = plans.cache.single({
    make: async () => (previewTags ? previewTags.read() : []),
    same: (a, b) => a.join("\n") === b.join("\n"),
  });
  /** Which feature file runs on which stories file, both ways (their paths with `/`). */
  const links = createStoriesLinks(onLinkedFeaturesChanged);
  /**
   * What each Storybook feature file's last plan was made from (`./planReads.ts`: with `/`),
   * which a file's event looks up. Kept across `clear()`, as what their hosts hold is.
   */
  const reads = createPlanReads();
  /**
   * Each Storybook feature file's label (`Feature: <name>`), as it was first read: kept until the
   * file's own event (`onFileChange`, which compares it) or the cache's clearing.
   */
  const labels = plans.cache.of<FeatureLabel>({
    same: (a, b) =>
      a.label === b.label && a.line === b.line && a.column === b.column,
  });

  /** Reads feature file `file`'s label (its plan's error, if it fails). */
  const readLabel = (file: string) => async () =>
    labelOf((await featurePlanOf(file)).gherkin.document, file);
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
  const storiesOf = (file: string): Promise<StoriesOf> =>
    stories(slash(file), () =>
      readStoriesFile(slash(file), indexers, storiesRead),
    );

  /**
   * Feature file `file` linked (its text `content`, else read): its plan, the Storybook steps, its links; the stories file
   * it names noted (none if its plan fails), whether it exists or not: an event of that file
   * concerns it. What it read is added to `read`.
   */
  const linkOf = async (
    file: string,
    content?: string,
    read: Set<string> = new Set(),
  ): Promise<
    | { plan: FailedPlan }
    | {
        plan: FeaturePlan;
        by: Awaited<ReturnType<typeof steps>>;
        linked: ReturnType<typeof featureLinksOf>;
      }
  > => {
    const plan = await planOf(file, content);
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
      if (linked.storiesFile === undefined) {
        // Not there: no stories are read, so the cache would have nothing its `add` event could
        // compare with (one never made hasn't changed). A read that failed is another than the
        // one that event makes: the file created makes this feature again. Not read here (the
        // file created since the links looked would be a read like the event's: no change).
        await stories(named, () =>
          Promise.reject(new Error(`no stories file ${named}`)),
        ).catch(() => undefined);
      }
    }
    return { plan, by, linked };
  };

  /** Feature file `file`'s Storybook plan (its text `content`, else read), what it read added to `read`. */
  const makeStorybookPlan = async (
    file: string,
    content: string | undefined,
    read: Set<string>,
  ): Promise<StorybookPlan | FailedPlan> => {
    const made = await linkOf(file, content, read);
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
      links: linked,
      label,
      sameLabel: await sameLabelOf(slash(file), label, read),
      stepErrors: by.errors,
      root: root(),
      storiesOf,
      // A title that can't be read (Storybook's `stories` patterns) may be by the next event.
      titleOf: async (storiesFile, userTitle) => {
        try {
          return await titleOf(storiesFile, userTitle);
        } catch (error) {
          read.add(readKey.titles);
          throw error;
        }
      },
      previewTags: await preview(),
    });
  };
  /** Feature file `file`'s Storybook plan, what it was made from recorded (`reads`). */
  const storybookOf = async (file: string, content?: string) => {
    const read = new Set<string>();
    const plan = await makeStorybookPlan(file, content, read).catch(failedPlan);
    // A failed plan's error may show where the Storybook steps are.
    if ("error" in plan) {
      read.add(readKey.places);
    }
    reads.record(slash(file), read);
    return plan;
  };

  return {
    /**
     * Feature file `file` made for Storybook (from its text `content`, else read): its stories
     * module, or what stops it.
     */
    storybookPlanOf: (
      file: string,
      content?: string,
    ): Promise<StorybookPlan | FailedPlan> => storybookOf(file, content),
    /**
     * Feature file `file` indexed for Storybook: its Storybook plan and its index entries, their
     * titles its stories module's (`./indexEntries.ts`). Storybook indexes a changed
     * feature file by its own watcher, which nothing orders with the host's: this ask may come
     * before the file's event (the plan is made from the file as it is now).
     */
    storybookIndexPlanOf: async (
      file: string,
    ): Promise<StorybookIndexPlan | FailedPlan> => {
      try {
        const plan = await storybookOf(file);
        return "error" in plan
          ? plan
          : {
              ...plan,
              indexEntries: indexEntriesOf({
                fileName: file,
                stories: plan.stories,
              }),
            };
      } catch (error) {
        return failedPlan(error);
      }
    },
    /**
     * The host's watcher reports `file` added, changed or deleted (`type`), the feature plans told
     * first (`supportFilesChanged`, their answer: whether the support files' list is another).
     * What it may have changed of what plans read is read again and compared (`changed`), and
     * what it gives back is the features whose plans read a part that's another (`reads`,
     * `./planReads.ts`):
     * - a feature file: its label (`label:`), and the stories files it's on, the one it named and
     *   the one it names now, if they differ or it's deleted (`on:`; deleted, it's forgotten). Its
     *   own module is its host's. One no `stories` pattern matches, never linked: nothing (a
     *   host's watcher reports every file, node or browser mode's features too).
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
      supportFilesChanged: boolean,
    ): Promise<string[]> => {
      const id = slash(file);
      /** The keys of what plans read that this event changed. */
      const changed: string[] = [];
      if (isFeatureFile(id)) {
        // One Storybook doesn't list (node or browser mode's, next to its features) is none of
        // its stories: never linked, so on no docs page and in no stories file's label check.
        if (!links.has(id) && !(await isStorybookFeature(id))) {
          return [];
        }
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
            await stories.changed(id, () =>
              readStoriesFile(id, indexers, storiesRead),
            )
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
      return stale.filter(links.has);
    },
    /** Which Storybook feature file runs on which stories file, both ways: the features map's. */
    links,
  };
};
