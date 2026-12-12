// Storybook: a stories file's stories, read as Storybook reads them (`loadCsf`,
// `storybook/internal/csf-tools`: CSF 3 and CSF factories, a factory story's own tests,
// `Story.test(…)`, left out: a scenario runs on a story), kept by the file's text in the
// caller's cache (`storiesByText`: a project's plans keep one, `./storybookPlans.ts`; its
// features, often several, each ask for them, and `loadCsf` parses it with Babel).
import { fileCache } from "@lotun/vitest-cucumber/internal/core";
import { readFile } from "node:fs/promises";
import { loadCsf } from "storybook/internal/csf-tools";
import { Tag } from "storybook/preview-api";

/**
 * A stories file's stories, as Storybook reads them: their exports, the meta's literal title (none: Storybook's automatic one) and tags, each story's own tags.
 */
export interface StoriesOf {
  exports: string[];
  title?: string;
  metaTags: string[];
  tags: Record<string, string[]>;
}

/** The title a stories file without a literal one is read with (Storybook's automatic one is the caller's). */
const untitled = "vitest-cucumber-untitled";

/** A cache of stories files' stories, each kept by its file's text. */
export const storiesByText = () => fileCache<StoriesOf>();

/**
 * Stories file `file` as it is on disk: its text, and its stories as Storybook's CSF parser reads
 * them (`loadCsf`), from `cache` while the text is the same (none: read).
 */
export const readStoriesFile = async (
  file: string,
  cache?: ReturnType<typeof storiesByText>,
) => {
  const content = await readFile(file, "utf8");
  const read = () => storiesOfCsf(content, file, Tag.PLAY_FN);
  return {
    content,
    stories: cache ? cache(file, content, read) : read(),
  };
};

/** Stories file `file`'s stories, read. */
export const storiesOfFile = async (file: string): Promise<StoriesOf> =>
  (await readStoriesFile(file)).stories;

/** The stories of stories file `file` (its `content`), read by Storybook's parser. */
const storiesOfCsf = (
  content: string,
  file: string,
  playTag: string,
): StoriesOf => {
  const csf = loadCsf(content, {
    fileName: file,
    makeTitle: (title?: string) => title ?? untitled,
  }).parse();
  // A factory story's tests (`Story.test(…)`) are entries of their own, with their story's export.
  const inputs = csf.indexInputs.filter(
    (input) => !("subtype" in input && input.subtype === "test"),
  );
  const metaTags = csf.meta?.tags ?? [];
  return {
    exports: inputs.map(({ exportName }) => exportName),
    ...(csf.meta?.title !== undefined &&
      csf.meta.title !== untitled && { title: csf.meta.title }),
    metaTags,
    // An entry's tags: the meta's, the story's own, then `play-fn` (`playTag`: Storybook's
    // `Tag.PLAY_FN`) if it has a `play`.
    tags: Object.fromEntries(
      inputs.map(({ exportName, tags = [] }) => [
        exportName,
        tags.slice(metaTags.length).filter((tag) => tag !== playTag),
      ]),
    ),
  };
};
