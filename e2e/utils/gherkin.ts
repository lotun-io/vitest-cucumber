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

/** Whether `text` is a regular expression written `/…/flags`. */
export const isRegexText = (text: string) => /^\/.*\/[a-z]*$/s.test(text);
