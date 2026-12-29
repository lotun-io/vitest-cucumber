// A feature file's Gherkin tags, for Vitest's tag definitions (`../plugin/tags.ts`): read from its
// document alone, every tag it adds (`./gherkinTags.ts`: a removal is no tag of its own).
// Main only.
import { generateMessages, makeSourceEnvelope } from "@cucumber/gherkin";
import { IdGenerator, SourceMediaType } from "@cucumber/messages";
import { addedTagsOf, joinTags } from "./gherkinTags.ts";

/** The tags of the feature file `uri`, `content`, in `language`: its document alone. */
export const tagsOf = (content: string, uri: string, language: string) => {
  const mediaType =
    makeSourceEnvelope(content, uri).source?.mediaType ??
    SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN;
  for (const { gherkinDocument } of generateMessages(content, uri, mediaType, {
    defaultDialect: language,
    includeGherkinDocument: true,
    includePickles: false,
    newId: IdGenerator.incrementing(),
  })) {
    if (gherkinDocument) {
      joinTags(gherkinDocument);
      return addedTagsOf(gherkinDocument);
    }
  }
  return [];
};
