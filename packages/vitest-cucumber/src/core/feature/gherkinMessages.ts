// A feature file's Gherkin messages, as cucumber parses it (`@cucumber/gherkin`, the steps of
// cucumber's own `gherkin-streams`: the media type by the file's extension, `.md` Gherkin in
// Markdown, then `generateMessages`): its document, its parse errors, its pickles if they're asked
// for. For its plan (`./plan.ts`) and its tags (`./featureTags.ts`).
// Main only.
import { generateMessages, makeSourceEnvelope } from "@cucumber/gherkin";
import { IdGenerator, SourceMediaType } from "@cucumber/messages";

/** The messages of the feature file `uri` (from the root, with `/`), `content`, in `language`. */
export const gherkinMessages = (
  content: string,
  uri: string,
  language: string,
  { pickles }: { pickles: boolean },
) =>
  generateMessages(
    content,
    uri,
    makeSourceEnvelope(content, uri).source?.mediaType ??
      SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN,
    {
      defaultDialect: language,
      includeGherkinDocument: true,
      includePickles: pickles,
      newId: IdGenerator.incrementing(),
    },
  );
