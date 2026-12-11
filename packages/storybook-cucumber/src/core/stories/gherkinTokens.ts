// A feature's highlights, as the Cucumber VS Code extension's language server classifies it: a port
// of `@cucumber/language-service`'s `getGherkinSemanticTokens` (2.1.0,
// `src/service/getGherkinSemanticTokens.ts`, MIT), not a dependency (22 MB of tree-sitter grammars
// the function doesn't use, and its own Gherkin; the user's call 2026-12-07). Changed on purpose: it
// takes the document the plan parsed (the project's `language`: every dialect's keywords as the
// parser read them; the original parses again, English unless the file says otherwise, and keeps
// what parsed of a broken file); it gives each token's line and column, not LSP's relative
// encoding; its walk is its own (the original's is `@cucumber/gherkin-utils`' `walkGherkinDocument`);
// and it marks no step parameters yet (the user's call 2026-12-11: main has no step definitions'
// expressions; the page may add them later from the support code it has loaded). Compared with the
// original (`tmp/docs-spike/compare.ts`): 146 feature files, 20,405 tokens, identical (2026-12-07,
// with expressions); this file, 176 feature files, 29,257 tokens, identical (2026-12-11, no
// expressions on either side). Main only.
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
} from "@cucumber/messages";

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
    for (const tag of list) {
      at(tag.location, tag.name, "type");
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
    // The lines after the opening delimiter, the closing one with them (0-based, from its 1-based line).
    const last = doc.location.line + doc.content.split(/\r?\n/).length;
    for (let line = doc.location.line; line <= last; line += 1) {
      const text = lines[line] ?? "";
      const indent = text.length - text.trimStart().length;
      token(line, indent, text.slice(indent), "string");
    }
  };
  const tableRow = (row: TableRow) => {
    const type = inExamples ? "property" : "string";
    for (const cell of row.cells) {
      at(cell.location, cell.value, type);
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
    for (const child of node.children) {
      if (child.background) {
        background(child.background);
      }
      if (child.scenario) {
        scenario(child.scenario);
      }
    }
  };

  for (const comment of document.comments) {
    at(comment.location, comment.text, "comment");
  }
  const { feature } = document;
  if (feature) {
    tags(feature.tags);
    at(feature.location, feature.keyword, "keyword");
    for (const child of feature.children) {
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
  }
  return tokens.sort((a, b) => a.line - b.line || a.character - b.character);
};

/**
 * Storybook's syntax theme colors these classes as they are (`keyword`, `string`, `variable`,
 * `property`, `comment`); the other two are drawn with a class it colors as an alias
 * (`storybook/theming`'s syntax colors, light and dark: read 2026-12-07).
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
