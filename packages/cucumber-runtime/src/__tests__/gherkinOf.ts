// The runtime's unit tests' Gherkin: a feature's document and pickles from its text, as a host
// gives them to `runScenario` (the plugin's from main's plan).
import {
  AstBuilder,
  compile,
  GherkinClassicTokenMatcher,
  Parser,
} from "@cucumber/gherkin";
import type { GherkinDocument, Pickle } from "@cucumber/messages";
import { IdGenerator } from "../utils/idGenerator.ts";

/** A feature file's Gherkin document and pickles. */
export interface FeatureGherkin {
  document: GherkinDocument;
  pickles: Pickle[];
}

/** The Gherkin document and pickles of feature file `uri`, whose text is `source`. */
export const gherkinOf = (source: string, uri: string): FeatureGherkin => {
  const newId = IdGenerator.incrementing();
  const document = {
    ...new Parser(
      new AstBuilder(newId),
      new GherkinClassicTokenMatcher(),
    ).parse(source),
    uri,
  };
  return { document, pickles: [...compile(document, uri, newId)] };
};
