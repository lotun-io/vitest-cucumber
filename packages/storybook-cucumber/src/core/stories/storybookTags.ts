// Storybook: a scenario's tags as its story's and its test's. A Gherkin tag written `@tag(<name>)`
// is the tag `<name>` (the plugin's `core/feature/gherkinTags.ts`): Storybook's own tags are
// written so (`@tag(!dev)` leaves a scenario's story out of the sidebar, `@tag(!test)`
// out of story tests, `@tag(dev)` puts back what a feature's tag, the story it runs on or its
// stories file's meta took away); any other is as it's written (`@smoke`). A story has its stories
// file's meta's tags, the story's own, then every tag of its scenario's, and Storybook combines
// them in order (`combineTags`: a later `!x` takes `x` off, a later `x` puts it back).
// Its test has what its story ends with, as the addon's own filter sees it (the preview's tags
// first: `./previewTags.ts`), but Storybook's built-in tags (its `Tag`: `dev`, `test`, `autodocs`,
// `manifest`, `play-fn`, …) and Svelte CSF's (its indexer's `svelte-csf-v5`, on every
// `.stories.svelte` entry and so on a scenario's story there: `./storiesFile.ts`; Svelte reads a
// tag starting `svelte-csf` as its own), which say what a story is in Storybook, not what a test
// is. The addon
// reads no Vitest tag: its `tags` option filters stories by theirs (`vitestTransform`'s
// `isValidTest`, `testStory`'s `skip`). `autodocs` and
// `manifest` are always taken off a scenario's story after its tags (`./featureStories.ts`).
// Storybook's tags are its own constants, `Tag` (`storybook/preview-api`, public API), never
// written here; Svelte's are its prefix (no constant of Storybook's). Main only.
import { combineTags, Tag } from "../storybook.ts";

/** Storybook tag `tag`, taken off (`!dev`). */
export const without = (tag: string) => `!${tag}`;

/** The start of Svelte CSF's own tags (`svelte-csf-v5`), as Svelte's renderer tells them. */
const svelteCsf = "svelte-csf";

/** Whether `tag`, or its `!` form, is one of Storybook's built-in tags (`Tag`), or Svelte CSF's. */
const isBuiltIn = (tag: string) => {
  const name = tag.replace(/^!/, "");
  return (
    (Object.values(Tag) as string[]).includes(name) ||
    name.startsWith(svelteCsf)
  );
};

/**
 * A story's `tags` in order (the preview's, its meta's, its own, its scenario's) as Storybook
 * combines them, its default ones first.
 */
export const storyTagsOf = (tags: readonly string[]) =>
  combineTags(Tag.TEST, Tag.DEV, ...tags);

/**
 * A story's `tags` in order (the preview's, its meta's, its own, its scenario's: `@tag(<name>)` as
 * `<name>`) as its Vitest test's: combined as Storybook combines them, without the built-in ones.
 */
export const testTagsOf = (tags: readonly string[]) =>
  combineTags(...tags).filter((tag) => !isBuiltIn(tag));

/**
 * The tags a project's tests may have (its feature files', its stories files' and its preview's
 * `tags`) as the Vitest tags it declares: without the `!` forms (no test has one) and the
 * built-in ones. A tag one scenario takes off is still declared (another may have it: Vitest
 * refuses a test's tag it doesn't know, and a filter's; one no test has is no error).
 */
export const declaredTagsOf = (tags: readonly string[]) => [
  ...new Set(tags.filter((tag) => !tag.startsWith("!") && !isBuiltIn(tag))),
];
