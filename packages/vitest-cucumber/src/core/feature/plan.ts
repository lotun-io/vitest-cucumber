// A feature file's plan, from its Gherkin, as cucumber parses it (`./gherkinMessages.ts`): its test
// tree, its parse errors, its Gherkin document and pickles. Of the plugin's options only the default language applies. Vitest, not cucumber,
// filters the tests (names, tags, lines). Main only.
import type { GherkinDocument, ParseError, Pickle } from "@cucumber/messages";
import type { FeatureGherkin, FeatureSuite } from "../../types/feature.ts";
import { featureTree } from "./featureTree.ts";
import { gherkinMessages } from "./gherkinMessages.ts";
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
  let document: GherkinDocument | undefined;
  const pickles: Pickle[] = [];
  const parseErrors: ParseError[] = [];
  const messages = gherkinMessages(content, uri, language, { pickles: true });
  for (const { gherkinDocument, pickle, parseError } of messages) {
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
