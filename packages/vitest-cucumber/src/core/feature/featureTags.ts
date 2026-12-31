// A feature file's Gherkin tags, for Vitest's tag definitions (`../plugin/tags.ts`): read from its
// document alone, every tag it adds (`./gherkinTags.ts`: a removal is no tag of its own).
// Main only.
import { gherkinMessages } from "./gherkinMessages.ts";
import { addedTagsOf, joinTags } from "./gherkinTags.ts";

/** The tags of the feature file `uri`, `content`, in `language`: its document alone. */
export const tagsOf = (content: string, uri: string, language: string) => {
  const messages = gherkinMessages(content, uri, language, { pickles: false });
  for (const { gherkinDocument } of messages) {
    if (gherkinDocument) {
      joinTags(gherkinDocument);
      return addedTagsOf(gherkinDocument);
    }
  }
  return [];
};
