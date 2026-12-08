// Storybook: a scenario's tags as its story's and its test's. A Gherkin tag written `@tag(<name>)`
// is the tag `<name>` (`../../feature/tagTransform.ts`, the user's call 2026-11-27): Storybook's
// own tags are written so (`@tag(!dev)` leaves a scenario's story out of the sidebar, `@tag(!test)`
// out of story tests, `@tag(dev)` puts back what a feature's tag, the story it runs on or its
// stories file's meta took away); any other is as it's written (`@smoke`). A story has its stories
// file's meta's tags, the story's own, then every tag of its scenario's, and Storybook combines
// them in order (`combineTags`: a later `!x` takes `x` off, a later `x` puts it back).
// Its test has what its story ends with, as the addon's own filter sees it (the preview's tags
// first: `./previewTags.ts`), but Storybook's built-in tags (its `Tag`: `dev`, `test`, `autodocs`,
// `manifest`, `play-fn`, …), which say what a story is in Storybook, not what a test is (the user's
// call, 2026-11-29, replacing 2026-11-27's: a tag a scenario took off anywhere was off its test, even
// put back). The addon reads no Vitest tag: its `tags` option filters stories by theirs (read
// 2026-11-29, 10.6.9: `vitestTransform`'s `isValidTest`, `testStory`'s `skip`). `autodocs` and
// `manifest` are always taken off a scenario's story after its tags (`./featureStories.ts`).
// Storybook's tags are its own constants, `Tag` (`storybook/preview-api`, public API), never
// written here.
import { combineTags } from "storybook/internal/csf";
import { Tag } from "storybook/preview-api";

/** Storybook's built-in tags, by name (`Tag`: `Tag.DEV` is `dev`). */
export type StorybookTags = typeof Tag;

/** Storybook's built-in tags (`storybook/preview-api`'s `Tag`). */
export const storybookTags: StorybookTags = Tag;

/** Storybook tag `tag`, taken off (`!dev`). */
export const without = (tag: string) => `!${tag}`;

/** Whether `tag`, or its `!` form, is one of Storybook's built-in tags (`builtIns`). */
const isBuiltIn = (tag: string, builtIns: StorybookTags) =>
  (Object.values(builtIns) as string[]).includes(tag.replace(/^!/, ""));

/**
 * A story's `tags` in order (the preview's, its meta's, its own, its scenario's: `@tag(<name>)` as
 * `<name>`) as its Vitest test's: combined as Storybook combines them, without the built-in ones
 * (`builtIns`).
 */
export const testTagsOf = (tags: readonly string[], builtIns: StorybookTags) =>
  combineTags(...tags).filter((tag) => !isBuiltIn(tag, builtIns));

/**
 * The tags a project's tests may have (its feature files', its stories files' and its preview's
 * `tags`) as the Vitest tags it declares: without the `!` forms (no test has one) and the
 * built-in ones. A tag one scenario takes off is still declared (another may have it: Vitest
 * refuses a test's tag it doesn't know, and a filter's; one no test has is no error).
 */
export const declaredTagsOf = (
  tags: readonly string[],
  builtIns: StorybookTags,
) => [
  ...new Set(
    tags.filter((tag) => !tag.startsWith("!") && !isBuiltIn(tag, builtIns)),
  ),
];
