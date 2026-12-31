// A feature's highlights, as the Cucumber VS Code extension's language server classifies it: a port
// of `@cucumber/language-service`'s `getGherkinSemanticTokens` (2.1.0,
// `src/service/getGherkinSemanticTokens.ts`, MIT), not a dependency (22 MB of tree-sitter grammars
// the function doesn't use, and its own Gherkin). Changed on purpose:
// - it takes the document the plan parsed (the project's `language`: every dialect's keywords as
//   the parser read them; the original parses again, English unless the file says otherwise, and
//   keeps what parsed of a broken file);
// - it gives each token's line and column, not LSP's relative encoding;
// - its walk is its own (the original's is `@cucumber/gherkin-utils`' `walkGherkinDocument`);
// - it marks no step parameters (main has no step definitions' expressions);
// - a tag after an emoji, and a table cell with an escape (`\|`, `\\`, `\n`), are marked as they're
//   written in the line (the parser counts an emoji before a tag as one character, and gives a cell's
//   value without its escapes: the original is off by them).
// Its tokens are the original's on the same files, but for a tag Gherkin cuts in two (`@tag(!@smoke)`):
// one here, as the plan's document has it. Main only.
import type {
  Background,
  DocString,
  Examples,
  GherkinDocument,
  Location,
  Rule,
  Scenario,
  Step,
  TableRow,
  Tag,
} from "@lotun/vitest-cucumber/@cucumber/messages";
import { gherkinChildren } from "./gherkinChildren.ts";

/** The language server's token types (its legend's order, `parameter` not made yet), each what it marks. */
export const gherkinTokenTypes = [
  "keyword", // Feature, Scenario, Given etc
  "parameter", // step parameters
  "string", // DocString content and ``` delimiter, table cells (except example table header rows)
  "type", // @tags and DocString ```type
  "variable", // step <placeholder>
  "property", // examples table header row
  "comment", // # comments
] as const;

export type GherkinTokenType = (typeof gherkinTokenTypes)[number];

/** A highlight: its line and character, 0-based (LSP's), its length and type. */
export interface GherkinToken {
  line: number;
  character: number;
  length: number;
  type: GherkinTokenType;
}

/** The feature's highlights (its text `source`, parsed as `document`), in the text's order. */
export const gherkinTokens = (
  source: string,
  document: GherkinDocument,
): GherkinToken[] => {
  const lines = source.split(/\r?\n/);
  const tokens: GherkinToken[] = [];
  const token = (
    line: number,
    character: number,
    text: string,
    type: GherkinTokenType,
  ) => {
    tokens.push({ line, character, length: text.length, type });
  };
  /** A location's column, 0-based (the parser gives every node's). */
  const columnOf = (location: Location) => (location.column ?? 1) - 1;
  const at = (location: Location, text: string, type: GherkinTokenType) => {
    token(location.line - 1, columnOf(location), text, type);
  };

  let inScenarioOutline = false;
  let inExamples = false;

  const tags = (list: readonly Tag[]) => {
    for (const { location, name } of list) {
      // At its column or after it: the parser counts an emoji in the tags before as one character.
      const line = lines[location.line - 1] ?? "";
      const character = line.indexOf(name, columnOf(location));
      token(location.line - 1, character, name, "type");
    }
  };
  const docString = (doc: DocString) => {
    at(doc.location, doc.delimiter, "string");
    if (doc.mediaType) {
      token(
        doc.location.line - 1,
        columnOf(doc.location) + doc.delimiter.length,
        doc.mediaType,
        "type",
      );
    }
    // The lines after the opening delimiter (0-based, from its 1-based line), down to the closing
    // one: the first that starts with the delimiter (a content line's is escaped). Not counted
    // from the content, which is the same text for no line and for an empty one.
    for (let line = doc.location.line; line < lines.length; line += 1) {
      const text = lines[line] ?? "";
      const indent = text.length - text.trimStart().length;
      token(line, indent, text.slice(indent), "string");
      if (text.startsWith(doc.delimiter, indent)) {
        break;
      }
    }
  };
  const tableRow = (row: TableRow) => {
    const type = inExamples ? "property" : "string";
    const line = lines[row.location.line - 1] ?? "";
    for (const { location } of row.cells) {
      // As it's written, its escapes too (its value has none), up to the next `|`.
      const [text = ""] =
        /^(?:\\.|[^\\|])*/.exec(line.slice(columnOf(location))) ?? [];
      at(location, text.trimEnd(), type);
    }
    inExamples = false;
  };
  const step = (node: Step) => {
    inExamples = false;
    at(node.location, node.keyword, "keyword");
    if (inScenarioOutline) {
      const line = node.location.line - 1;
      const startOfText = (lines[line] ?? "").indexOf(node.text);
      for (const match of node.text.matchAll(/(<[^>]+>)/g)) {
        token(line, startOfText + match.index, match[0], "variable");
      }
    }
    if (node.docString) {
      docString(node.docString);
    }
    for (const row of node.dataTable?.rows ?? []) {
      tableRow(row);
    }
  };
  const background = (node: Background) => {
    at(node.location, node.keyword, "keyword");
    node.steps.forEach(step);
  };
  const examples = (node: Examples) => {
    tags(node.tags);
    inExamples = true;
    at(node.location, node.keyword, "keyword");
    for (const row of [node.tableHeader, ...node.tableBody]) {
      if (row) {
        tableRow(row);
      }
    }
  };
  const scenario = (node: Scenario) => {
    tags(node.tags);
    inScenarioOutline = node.examples.length > 0;
    at(node.location, node.keyword, "keyword");
    node.steps.forEach(step);
    node.examples.forEach(examples);
  };
  const rule = (node: Rule) => {
    tags(node.tags);
    at(node.location, node.keyword, "keyword");
  };

  for (const comment of document.comments) {
    at(comment.location, comment.text, "comment");
  }
  const { feature } = document;
  if (feature) {
    tags(feature.tags);
    at(feature.location, feature.keyword, "keyword");
  }
  for (const child of gherkinChildren(document)) {
    if (child.background) {
      background(child.background);
    }
    if (child.scenario) {
      scenario(child.scenario);
    }
    if (child.rule) {
      rule(child.rule);
    }
  }
  return tokens.sort((a, b) => a.line - b.line || a.character - b.character);
};

/**
 * Storybook's syntax theme colors these classes as they are (`keyword`, `string`, `variable`,
 * `property`, `comment`); the other two are drawn with a class it colors as an alias
 * (`storybook/theming`'s syntax colors, light and dark).
 */
const classOf: Partial<Record<GherkinTokenType, string>> = {
  type: "type.tag",
  parameter: "parameter.variable",
};

/** A highlight as the page draws it: its offset in the text, its length, its class (`type.alias`). */
export type GherkinSpan = [offset: number, length: number, kind: string];

/** The feature's highlights (its text `source`, parsed as `document`) as the page draws them. */
export const gherkinSpans = (
  source: string,
  document: GherkinDocument,
): GherkinSpan[] => {
  const starts: number[] = [];
  let offset = 0;
  for (const line of source.split("\n")) {
    starts.push(offset);
    offset += line.length + 1;
  }
  return gherkinTokens(source, document).map(
    ({ line, character, length, type }): GherkinSpan => [
      (starts[line] ?? 0) + character,
      length,
      classOf[type] ?? type,
    ],
  );
};
