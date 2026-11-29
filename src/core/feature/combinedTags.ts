// A test's tags from its tags in order, as Storybook combines a story's (its `combineTags`, the
// user's call 2026-11-29, in every mode): a tag `!x` (written `@tag(!x)`: `./tagTransform.ts`)
// takes `x` off what came before it, a later `x` puts it back, and no `!x` is a tag of its own. A
// scenario's Gherkin tags come outer first (its feature's, its rule's, its own, its examples'), so
// the innermost wins. Storybook's own isn't imported: it's an optional peer, which node and browser
// mode never load (`../storybook/stories/__tests__/storybookTags.test.ts` checks the two agree).
// Main only.

/** `tags`, in order, combined: each `!x` takes `x` off, and is dropped. */
export const combinedTags = (tags: readonly string[]): string[] => {
  const combined = new Set<string>();
  for (const tag of tags) {
    if (tag.startsWith("!")) {
      combined.delete(tag.slice(1));
    } else {
      combined.add(tag);
    }
  }
  return [...combined];
};
