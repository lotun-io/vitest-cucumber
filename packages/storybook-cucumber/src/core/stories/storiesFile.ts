// Storybook: a stories file's stories, read as Storybook reads them: by the project's indexers
// (its presets' `experimental_indexers`, ours left out), the first whose `test` matches the file,
// as Storybook's index picks one (its `extractStories`), its entries (`createIndex`) the file's
// stories. So whatever Storybook indexes: CSF, by Storybook's own CSF indexer (`loadCsf`, CSF 3 and
// CSF factories), Svelte CSF (`.stories.svelte`, by `@storybook/svelte`'s), a project's own
// format. A factory story's own tests (`Story.test(…)`) left out: a scenario runs on a story. Both
// hosts give the project's indexers (`storiesIndexersOf`: `../project.ts`,
// `../vitest/storyTests.ts`), asked once. Kept by the file's text in the caller's cache
// (`storiesByText`: a project's plans keep one, `./storybookPlans.ts`; its features, often
// several, each ask for them, and an indexer reads the file). Main only.
import {
  featureFilePattern,
  fileCache,
} from "@lotun/vitest-cucumber/internal/core";
import { readFile } from "node:fs/promises";
import type { PresetOptions } from "../project.ts";
import { Tag } from "../storybook.ts";
import type { Indexer } from "./indexEntries.ts";

/**
 * A stories file's stories, as Storybook reads them: their exports, the meta's literal title (none: Storybook's automatic one), its literal `id` (none: its title's) and tags, each story's own tags.
 */
export interface StoriesOf {
  exports: string[];
  title?: string;
  id?: string;
  metaTags: string[];
  tags: Record<string, string[]>;
}

/** The indexers a project's stories files are read by: Storybook's, ours left out (a feature file is no stories file). */
export type StoriesIndexers = () => Promise<Indexer[]>;

/**
 * The indexers of the project of Storybook's `options` (its presets' `experimental_indexers`),
 * asked at the first read (a host may not have them before), ours left out; an ask that fails is
 * each waiting read's error, and the next read asks again.
 */
export const storiesIndexersOf = (options: PresetOptions): StoriesIndexers => {
  let indexers: Promise<Indexer[]> | undefined;
  return () =>
    (indexers ??= options.presets
      .apply<Indexer[]>("experimental_indexers", [], options)
      .then((all) => all.filter(({ test }) => test !== featureFilePattern))
      .catch((error: unknown) => {
        indexers = undefined;
        throw error;
      }));
};

/** The title a stories file without a literal one is read with (Storybook's automatic one is the caller's). */
const untitled = "vitest-cucumber-untitled";

/** A cache of stories files' stories, each kept by its file's text. */
export const storiesByText = () => fileCache<Promise<StoriesOf>>();

/**
 * Stories file `file` as it is on disk: its text, and its stories as the first of `indexers`
 * that takes it reads them, from `cache` while the text is the same (none: read). A read that
 * fails isn't kept: the next one reads again.
 */
export const readStoriesFile = async (
  file: string,
  indexers: StoriesIndexers,
  cache?: ReturnType<typeof storiesByText>,
) => {
  const content = await readFile(file, "utf8");
  const read = () => storiesOfIndexers(file, indexers);
  const stories = cache
    ? cache(file, content, () =>
        read().catch((error: unknown) => {
          cache.drop(file);
          throw error;
        }),
      )
    : read();
  return { content, stories: await stories };
};

/**
 * `tags` but one of each of `metaTags`, by value: a story's own tags. An entry's tags are its
 * meta's, then its own, then the indexer's (`play-fn`; Svelte's indexer ends both lists with
 * `svelte-csf-v5`): the meta's aren't always first in the same number.
 */
const ownTagsOf = (tags: readonly string[], metaTags: readonly string[]) => {
  const left = [...metaTags];
  return tags.filter((tag) => {
    const at = left.indexOf(tag);
    if (at === -1) return true;
    left.splice(at, 1);
    return false;
  });
};

/** The stories of stories file `file`, read by the first of `indexers` that takes it. */
const storiesOfIndexers = async (
  file: string,
  indexers: StoriesIndexers,
): Promise<StoriesOf> => {
  const indexer = (await indexers()).find(({ test }) => test.exec(file));
  if (indexer === undefined) {
    throw new Error(`no indexer of Storybook's takes ${file}`);
  }
  const inputs = (
    await indexer.createIndex(file, {
      makeTitle: (title?: string) => title ?? untitled,
    })
  ).filter((input) => input.type === "story" && input.subtype !== "test");
  // The meta's title, id and tags: each entry's (an indexer that writes no `metaTags`: none, every
  // tag the story's own, combined the same).
  const [first] = inputs;
  const metaTags = first?.metaTags ?? [];
  return {
    exports: inputs.map(({ exportName }) => exportName),
    ...(first?.title !== undefined &&
      first.title !== untitled && { title: first.title }),
    ...(first?.metaId !== undefined && { id: first.metaId }),
    metaTags,
    tags: Object.fromEntries(
      inputs.map(({ exportName, tags = [] }) => [
        exportName,
        ownTagsOf(tags, metaTags).filter((tag) => tag !== Tag.PLAY_FN),
      ]),
    ),
  };
};
