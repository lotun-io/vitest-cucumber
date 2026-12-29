// A feature file's plan, from its Gherkin, as cucumber parses it (`@cucumber/gherkin`, the steps of
// cucumber's own `gherkin-streams`: the media type by the file's extension, `.md` Gherkin in
// Markdown, then `generateMessages`): its test tree, its parse errors, its Gherkin document and
// pickles. Of the plugin's options only the default language applies. Vitest, not cucumber,
// filters the tests (names, tags, lines). Main only.
import { generateMessages, makeSourceEnvelope } from "@cucumber/gherkin";
import {
  IdGenerator,
  SourceMediaType,
  type GherkinDocument,
  type ParseError,
  type Pickle,
} from "@cucumber/messages";
import type { FeatureGherkin, FeatureSuite } from "../../types/feature.ts";
import { featureTree } from "./featureTree.ts";
import { joinTags, withCombinedTags } from "./gherkinTags.ts";

export interface Plan {
  tree: FeatureSuite;
  /** Its parse errors, as cucumber's Gherkin parser reports them. */
  parseErrors: ParseError[];
  gherkin?: FeatureGherkin;
}

/** The plan of the feature file `uri` (from the root, with `/`), `content`, in `language`. */
export const planOf = (
  content: string,
  uri: string,
  language: string,
): Plan => {
  const mediaType =
    makeSourceEnvelope(content, uri).source?.mediaType ??
    SourceMediaType.TEXT_X_CUCUMBER_GHERKIN_PLAIN;
  let document: GherkinDocument | undefined;
  const pickles: Pickle[] = [];
  const parseErrors: ParseError[] = [];
  for (const { gherkinDocument, pickle, parseError } of generateMessages(
    content,
    uri,
    mediaType,
    {
      defaultDialect: language,
      includeGherkinDocument: true,
      includePickles: true,
      newId: IdGenerator.incrementing(),
    },
  )) {
    if (gherkinDocument) {
      joinTags(gherkinDocument);
      document = gherkinDocument;
    }
    if (pickle) {
      pickles.push(pickle);
    }
    if (parseError) {
      parseErrors.push(parseError);
    }
  }
  // Their tags as the plugin reads them (`./gherkinTags.ts`): combined, `@tag(…)` read.
  const combined = withCombinedTags(document, pickles);
  return {
    tree: featureTree(document, combined),
    parseErrors,
    ...(document && { gherkin: { document, pickles: combined } }),
  };
};
