// Storybook: what each feature's plan was made from besides its own file (its reads, by key:
// `./storybookPlans.ts`), so a file's event gives back exactly the features that read a part it
// changed. A plan's reads replace the ones before (it's made again from what it reads now).
// - `steps`: the Storybook steps' expressions (every feature linked with them);
// - `places`: where the Storybook steps are (only a failed plan's error shows them);
// - `stories:<file>`: the stories of the stories file a feature names (whether it exists or not);
// - `label:<feature>`: another feature's label, checked against its own (one id on a stories file);
// - `on:<file>`: which features are on a stories file (one arriving may have its label);
// - `titles`: Storybook's automatic titles, which failed to be read (its `stories` patterns): any
//   file's event may find them readable again (no file says so);
// - `preview`: the preview's tags (`./previewTags.ts`: a story test's first).
// Main only.

/** A key of what a plan read (see the header). */
export const readKey = {
  steps: "steps",
  places: "places",
  stories: (file: string) => `stories:${file}`,
  label: (feature: string) => `label:${feature}`,
  on: (storiesFile: string) => `on:${storiesFile}`,
  titles: "titles",
  preview: "preview",
};

/** Which feature's plan read what (its keys). */
export const createPlanReads = () => {
  const reads = new Map<string, ReadonlySet<string>>();
  return {
    /** Feature `feature`'s plan was made from `keys`, and nothing else (but its own file). */
    record: (feature: string, keys: Iterable<string>) => {
      reads.set(feature, new Set(keys));
    },
    /** Forgets feature `feature` (deleted). */
    forget: (feature: string) => {
      reads.delete(feature);
    },
    /** Whether any feature's plan read `key`. */
    isRead: (key: string) => [...reads.values()].some((read) => read.has(key)),
    /** The features whose plans read any of `keys`, in the order they were first made. */
    readersOf: (keys: readonly string[]): string[] =>
      [...reads].flatMap(([feature, read]) =>
        keys.some((key) => read.has(key)) ? [feature] : [],
      ),
    /** Forgets everything. */
    clear: () => {
      reads.clear();
    },
  };
};
