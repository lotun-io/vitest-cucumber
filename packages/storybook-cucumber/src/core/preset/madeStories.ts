// `storybook dev`: what each feature's stories module was last made of, where it's used: the text
// the preview's transform served the page (`./previewPlugin.ts`) and what Storybook's index was
// made from (`./indexer.ts`: the module's code and titles, `../stories/indexEntries.ts`' inputs
// but Storybook's own `makeTitle`, the same for a server). A feature out of date (`./devWatch.ts`:
// its stories file, the Storybook steps or another's label saved) is made again and compared with
// each, and only what's another is made again there: its module reloaded, Storybook's index told.
// Each of those renders an open story again, and the two together can meet Storybook's race
// (`notes/issues.md` 47): a change that leaves the module as it was touches no page. The two are
// recorded apart, each as it's made: a page may load the module, or the index read the feature,
// at any time. One not made yet, or whose plan failed, is another. Main only.
import { slash } from "../../utils/slash.ts";

/** What a feature's index entries are made of: its stories module's code and titles. */
export interface IndexedFrom {
  code: string;
  title: string;
  titles: Record<string, string>;
}

/** Each feature's stories module as last made for the page and for Storybook's index. */
export const createMadeStories = () => {
  /** The text the page was last served, by feature. */
  const served = new Map<string, string>();
  /** What the index was last made from, by feature (`indexedText`). */
  const indexed = new Map<string, string>();
  const indexedText = ({ code, title, titles }: IndexedFrom) =>
    JSON.stringify([code, title, titles]);
  const record = (
    made: Map<string, string>,
    feature: string,
    value: string | undefined,
  ) => {
    if (value === undefined) {
      made.delete(slash(feature));
    } else {
      made.set(slash(feature), value);
    }
  };
  const another = (
    made: Map<string, string>,
    feature: string,
    value: string | undefined,
  ) => value === undefined || made.get(slash(feature)) !== value;
  return {
    /** Feature `feature`'s module served the page as `text` (none: its plan failed). */
    served: (feature: string, text: string | undefined) => {
      record(served, feature, text);
    },
    /** Feature `feature` indexed from `stories` (none: its plan failed). */
    indexed: (feature: string, stories: IndexedFrom | undefined) => {
      record(indexed, feature, stories && indexedText(stories));
    },
    /** Whether `text` is another than the one feature `feature`'s module was last served as. */
    servedAnother: (feature: string, text: string | undefined) =>
      another(served, feature, text),
    /** Whether `stories` are another than what feature `feature` was last indexed from. */
    indexedAnother: (feature: string, stories: IndexedFrom | undefined) =>
      another(indexed, feature, stories && indexedText(stories)),
  };
};

/** Each feature's stories module as last made (`createMadeStories`). */
export type MadeStories = ReturnType<typeof createMadeStories>;
