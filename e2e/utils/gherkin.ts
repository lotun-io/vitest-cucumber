// What the generator writes into the e2e feature files, and what their steps read back: a table
// cell, a doc string, a quoted name, a regular expression as text. Anywhere (the generator in Node,
// the steps in the e2e worker).

/** A table cell's text: Gherkin's escapes (`\\`, `\|`, `\n`). */
export const cell = (text: string) =>
  text.replaceAll("\\", "\\\\").replaceAll("|", "\\|").replaceAll("\n", "\\n");

/** A table's row of `cells`. */
export const row = (cells: readonly string[]) =>
  `| ${cells.map(cell).join(" | ")} |`;

/**
 * A doc string's lines: `text` (its last newline dropped: the steps that read one write it back),
 * `"""` its delimiter, else (it has `"""`) `` ``` ``.
 */
export const docString = (text: string, mediaType = "") => {
  const content = text.endsWith("\n") ? text.slice(0, -1) : text;
  const delimiter = content.includes('"""') ? "```" : '"""';
  if (content.includes(delimiter)) {
    throw new Error(`a doc string can't have both """ and \`\`\`: ${content}`);
  }
  return [`${delimiter}${mediaType}`, ...content.split("\n"), delimiter];
};

/**
 * A file's text from the doc string that wrote it (`docString`, which drops its last newline): the
 * newline written back.
 */
export const fileTextOf = (text: string | undefined) => `${text ?? ""}\n`;

/** A table cell for a list with nothing in it (an empty cell: the list isn't given, not checked). */
export const none = "(none)";

/**
 * A test's tags as a table cell, in their order, a space between: none given an empty cell (not
 * checked), an empty list `none` (the test has no tag).
 */
export const tagsCell = (tags: readonly string[] | undefined) => {
  if (tags === undefined) {
    return "";
  }
  if (tags.includes(none)) {
    throw new Error(`a tag can't be named ${none}: the cell of no tags`);
  }
  return tags.length === 0 ? none : tags.join(" ");
};

/** The tags a cell written by `tagsCell` expects, as `tags.join(" ")` gives a test's. */
export const tagsOf = (cell: string) => (cell === none ? "" : cell);

/** `name` in quotes, as a step's `{string}` reads it (no `"` in it). */
export const quoted = (name: string) => {
  if (name.includes('"')) {
    throw new Error(`a quoted name can't have a '"': ${name}`);
  }
  return `"${name}"`;
};

/** A regular expression as text, `/source/flags` (`String(regex)`), read back. */
export const regexOf = (text: string) => {
  const match = /^\/(.*)\/([a-z]*)$/s.exec(text);
  if (!match) {
    throw new Error(`not a regular expression written /…/flags: ${text}`);
  }
  return new RegExp(match[1] ?? "", match[2]);
};

/**
 * A table's two cells for an error a check expects: a part of its message (`ERROR`), or a regular
 * expression it matches (`ERROR MATCHING`, written `/…/flags`); the other one empty.
 */
export const errorCells = (error: string | RegExp | undefined) => ({
  part: typeof error === "string" ? error : "",
  matching: error instanceof RegExp ? String(error) : "",
});

/**
 * Whether some of `messages` is the error a row's cells expect (`errorCells`): none expected is
 * `undefined`.
 */
export const hasError = (
  messages: readonly string[],
  { part, matching }: { part: string; matching: string },
) => {
  if (part === "" && matching === "") {
    return undefined;
  }
  const regex = matching === "" ? undefined : regexOf(matching);
  return messages.some(
    (message) =>
      (part === "" || message.includes(part)) &&
      (!regex || regex.test(message)),
  );
};
