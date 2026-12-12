// Prettier's formatting of `.feature` files: Cucumber's own, `@cucumber/gherkin-utils`' `pretty`,
// the one the Cucumber VS Code extension formats with (its language server's), so the editor and
// `pnpm lint:prettier` write the same file. Its style is Cucumber's: no blank line inside a
// scenario, a doc string's empty lines indented as its others, a cell that is a number
// (`Number` reads it whole: `12`, not `12/40`) right-aligned. A file Gherkin can't parse is
// Prettier's error, as with any parser.
// Markdown feature files (`.feature.md`) aren't formatted (`.prettierignore`).
import {
  AstBuilder,
  GherkinClassicTokenMatcher,
  Parser,
} from "@cucumber/gherkin";
import { pretty } from "@cucumber/gherkin-utils";
import { IdGenerator, type GherkinDocument } from "@cucumber/messages";
import type { Plugin } from "prettier";

/**
 * A feature file as Prettier holds it: its document, not as Prettier's root (a root's `comments`
 * Prettier would attach to nodes and expect each printed), and its text's length.
 */
interface Feature {
  document: GherkinDocument;
  length: number;
}

const plugin: Plugin<Feature> = {
  languages: [
    {
      name: "Gherkin",
      parsers: ["gherkin-utils"],
      extensions: [".feature"],
      // The Cucumber extension's language id, and the Cucumber (Gherkin) Full Support one's.
      vscodeLanguageIds: ["cucumber", "feature"],
    },
  ],
  parsers: {
    "gherkin-utils": {
      astFormat: "gherkin-utils",
      parse: (text) => ({
        document: new Parser(
          new AstBuilder(IdGenerator.incrementing()),
          new GherkinClassicTokenMatcher(),
        ).parse(text),
        length: text.length,
      }),
      locStart: () => 0,
      locEnd: (feature) => feature.length,
    },
  },
  printers: {
    "gherkin-utils": {
      print: (path) => pretty(path.node.document),
    },
  },
};

export default plugin;
