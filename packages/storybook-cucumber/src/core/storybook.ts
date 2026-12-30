// Storybook, as the addon's main code has it: every value and type of Storybook's packages that
// `core/` uses, imported here and nowhere else in it (ESLint's rule, `eslint.config.ts`), so this
// file is the list to check on a Storybook update. Most are internal modules, without semver
// (`storybook/internal/*`); what the code relies on of each, and of Storybook's behavior beyond
// its imports, is in `docs/content/developers/storybook/updating.mdx`. The page's code (`worker/`)
// imports Storybook's packages itself, each entry those its ESLint rule allows: a page shares no
// module with main, and Storybook's builder breaks a re-export of its packages there
// (`docs/content/developers/issues.mdx` 40). Main only.

// A file's path and title as Storybook makes them: the preview's file (`previewTags.ts`), a
// stories file's automatic title (`storiesTitle.ts`), a story's import path (`devWatch.ts`); the
// folder a Vitest config is looked for up to (`vitestSettings.ts`); the `stories` entries' folders
// (`storiesFolders.ts`); the
// files Storybook's CSF indexer reads (the tests' stand-in for it,
// `stories/__tests__/csfIndexer.ts`).
export {
  STORY_FILE_TEST_REGEXP,
  getInterpretedFile,
  getProjectRoot,
  getStoryTitle,
  normalizeStories,
  normalizeStoryPath,
  slash,
} from "storybook/internal/common";
// Ids and tags as Storybook makes them: a title's id (`sanitize`: `featureStories.ts`,
// `linkedFeature.ts`, `storybookPlan.ts`, `storybookPlans.ts`), a story's (`storyIds.ts`), tags
// combined (`storybookTags.ts`), a title's parts as the sidebar has them (`titleToPath`: the tests').
export {
  combineTags,
  sanitize,
  storyNameFromExport,
  titleToPath,
  toId,
} from "storybook/internal/csf";
// A CSF module read as Storybook's indexer reads it: a feature's own (`indexEntries.ts`,
// `indexer.ts`; a stories file is read by the project's indexers, `storiesFile.ts`, the tests'
// stand-in for Storybook's CSF indexer this one); a preview's static fields (`previewTags.ts`).
export { loadCsf, readConfig } from "storybook/internal/csf-tools";
// Storybook's built-in tags, public API (`featureStories.ts`, `storiesFile.ts`,
// `storybookTags.ts`).
export { Tag } from "storybook/preview-api";
// A preset's options (`project.ts`), a `stories` entry (`storiesFolders.ts`, `storiesTitle.ts`).
export type { Options, StoriesEntry } from "storybook/internal/types";
