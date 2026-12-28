// A Gherkin tag's name as a Vitest tag's: Vitest's own rules for a declared tag's name (a copy of
// Vitest 5.1.2's `resolveTestConfig`, `dist/chunks/index.*.js`, its messages: not public API), which
// it applies only to its config's own `test.tags`, never to the tags the plugin declares after it
// (`../plugin/tags.ts`). Its `name` and uniqueness checks left out: a Gherkin tag always has a name,
// and the plugin declares each once. Main only.

/** Why `name` can't be a Vitest tag, or `undefined` if it can. */
export const invalidTagReason = (name: string): string | undefined => {
  if (/\s/.test(name)) {
    return `Tag name "${name}" is invalid. Tag names cannot contain spaces.`;
  }
  if (/[!()*|&]/.test(name)) {
    return `Tag name "${name}" is invalid. Tag names cannot contain "!", "*", "&", "|", "(", or ")".`;
  }
  if (/^\s*(?:and|or|not)\s*$/i.test(name)) {
    return `Tag name "${name}" is invalid. Tag names cannot be a logical operator like "and", "or", "not".`;
  }
  return undefined;
};
