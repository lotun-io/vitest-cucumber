// Storybook's CSF indexer, as its common preset has it (not exported: its `csfIndexer`): the files
// its `STORY_FILE_TEST_REGEXP` matches, an empty one no entry, else `loadCsf`'s entries. The
// project's indexers for tests that read stories files without Storybook's presets
// (`csfIndexers`).
import { readFile } from "node:fs/promises";
import { loadCsf, STORY_FILE_TEST_REGEXP } from "../../storybook.ts";
import type { Indexer } from "../indexEntries.ts";
import type { StoriesIndexers } from "../storiesFile.ts";

/** Storybook's CSF indexer. */
export const csfIndexer: Indexer = {
  test: STORY_FILE_TEST_REGEXP,
  createIndex: async (fileName, options) => {
    const code = await readFile(fileName, "utf8");
    return code.trim().length === 0
      ? []
      : loadCsf(code, { ...options, fileName }).parse().indexInputs;
  },
};

/** A project's indexers with Storybook's CSF indexer alone (ours is never among them). */
export const csfIndexers: StoriesIndexers = () => Promise.resolve([csfIndexer]);
