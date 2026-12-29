// A feature file's tags as the plugin reads them. Gherkin splits a tag line at every `@`, so
// `@tag(!@smoke)` reaches us as `@tag(!` and `@smoke)`: pieces written as one (each starting where the
// one before it ends, no space between) are joined back, an unclosed `@tag(` to the piece that ends
// with `)`. That's done once, in the document, as it's parsed (`joinTags`): everything else here, and
// whoever gets the document, has each tag whole, as written.
//
// A tag is a plain one (`@smoke`), `@tag(<name>)` (the tag `<name>` exactly as written: Storybook's
// `dev`, or `@smoke`), or `@tag(!<name>)`, which takes `<name>` away from the tags before it. Every
// name checked by Vitest's rules (`./tagNames.ts`): a `!` only as `@tag(!…)`'s first character. One
// rule of ours: an `@` only as the name's first character, as in a plain tag, which Gherkin ends at
// the next `@`. A `@tag(` that isn't closed, or names nothing: Vitest's message for the text as
// written (it has `(`).
//
// A pickle's tags combined in Gherkin's order (its feature's, its rule's, its scenario's, its
// examples'): a removal takes the tag away, a later one puts it back; a removal is never a tag of its
// own. The pickles get the combined tags, so every hook, test and filter sees the same; a pickle's
// tags as written can be read from the document (`readTagsOf`: a removal kept, for whoever combines
// them with tags of its own, Storybook's stories). Main only.
import type {
  GherkinDocument,
  Pickle,
  PickleTag,
  Tag,
} from "@cucumber/messages";
import { invalidTagReason } from "./tagNames.ts";

/** A written tag read: the tag it adds or takes away, or why it can't be read. */
export type ReadTag =
  { name: string; remove: boolean; error?: undefined } | { error: string };

/** A node's tags (its tag lines) with Gherkin's pieces joined back, each at its first piece's place, with its id. */
const joined = (tags: readonly Tag[]): Tag[] => {
  const written: Tag[] = [];
  let open: { tag: Tag; line: number; end: number } | undefined;
  for (const piece of tags) {
    const { name, location } = piece;
    const { line, column = 1 } = location;
    // Gherkin's columns count characters: an emoji is one, two in a string's length.
    const end = column + [...name].length;
    if (open && line === open.line && column === open.end) {
      open.tag.name += name;
      open.end = end;
      if (name.endsWith(")")) {
        open = undefined;
      }
      continue;
    }
    open = undefined;
    const tag = { ...piece };
    written.push(tag);
    if (name.startsWith("@tag(") && !name.endsWith(")")) {
      open = { tag, line, end };
    }
  }
  return written;
};

/** What `document` can have tags on, in order: its feature, rules, scenarios, examples. */
const taggedNodesOf = (document: GherkinDocument | undefined) => {
  const feature = document?.feature;
  const nodes: { tags: readonly Tag[] }[] = feature ? [feature] : [];
  for (const child of feature?.children ?? []) {
    if (child.rule) {
      nodes.push(child.rule);
    }
    for (const { scenario } of [child, ...(child.rule?.children ?? [])]) {
      if (scenario) {
        nodes.push(scenario, ...scenario.examples);
      }
    }
  }
  return nodes;
};

/** Makes every tag of `document`, just parsed, whole: Gherkin's pieces of one joined back. */
export const joinTags = (document: GherkinDocument) => {
  for (const node of taggedNodesOf(document)) {
    node.tags = joined(node.tags);
  }
};

/** Every tag written in `document`, in order. */
const writtenTagsOf = (document: GherkinDocument | undefined): Tag[] =>
  taggedNodesOf(document).flatMap(({ tags }) => tags);

/** Reads a written tag: what it adds or takes away. */
export const readTag = (text: string): ReadTag => {
  if (!text.startsWith("@tag(")) {
    const reason = invalidTagReason(text);
    return reason === undefined
      ? { name: text, remove: false }
      : { error: reason };
  }
  const inner = text.endsWith(")") ? text.slice("@tag(".length, -1) : "";
  const remove = inner.startsWith("!");
  const name = remove ? inner.slice(1) : inner;
  if (name === "") {
    // Not closed, or naming nothing: the text as written isn't a tag Vitest takes.
    return {
      error: invalidTagReason(text) ?? `Tag name "${text}" is invalid.`,
    };
  }
  if (name.includes("@", 1)) {
    return {
      error: `Tag name "${name}" is invalid. Tag names can have "@" only as the first character.`,
    };
  }
  const reason = invalidTagReason(name);
  return reason === undefined ? { name, remove } : { error: reason };
};

/** The first tag of `document` that can't be read, and where. */
export const tagError = (document: GherkinDocument | undefined) => {
  for (const { name, location } of writtenTagsOf(document)) {
    const read = readTag(name);
    if (read.error !== undefined) {
      const { line, column = 1 } = location;
      return { message: read.error, line, column };
    }
  }
  return undefined;
};

/** The tag names `document`'s tests may have: every tag it adds (once). */
export const addedTagsOf = (document: GherkinDocument | undefined) => {
  const names = new Set<string>();
  for (const tag of writtenTagsOf(document)) {
    const read = readTag(tag.name);
    if (read.error === undefined && !read.remove) {
      names.add(read.name);
    }
  }
  return [...names];
};

/** `document`'s pickles with their tags combined (in Gherkin's order, removals applied). */
export const withCombinedTags = (
  document: GherkinDocument | undefined,
  pickles: readonly Pickle[],
): Pickle[] => {
  const written = new Map(
    writtenTagsOf(document).map(({ id, name }) => [id, name]),
  );
  return pickles.map((pickle) => {
    const combined = new Map<string, PickleTag>();
    for (const { astNodeId } of pickle.tags) {
      const text = written.get(astNodeId);
      // Not a tag's first piece: it's in that one's name.
      if (text === undefined) {
        continue;
      }
      const read = readTag(text);
      if (read.error !== undefined) {
        continue;
      }
      combined.delete(read.name);
      if (!read.remove) {
        combined.set(read.name, { name: read.name, astNodeId });
      }
    }
    return { ...pickle, tags: [...combined.values()] };
  });
};

/**
 * `pickle`'s tags as written in `document`, read, in Gherkin's order (its feature's, its rule's, its
 * scenario's, its examples'): an added tag its name, a removal `!<name>`; one that can't be read
 * left out. Combined in order (a removal takes the tag away, a later one puts it back), they're
 * the pickle's combined tags (`withCombinedTags`).
 */
export const readTagsOf = (
  document: GherkinDocument,
  pickle: Pickle,
): string[] => {
  const [scenarioId, rowId] = pickle.astNodeIds;
  const feature = document.feature;
  const nodes: (readonly Tag[])[] = [feature?.tags ?? []];
  for (const child of feature?.children ?? []) {
    const inRule = child.rule?.children ?? [];
    for (const { scenario } of [child, ...inRule]) {
      if (scenario?.id !== scenarioId) {
        continue;
      }
      if (child.rule) {
        nodes.push(child.rule.tags);
      }
      nodes.push(scenario.tags);
      const examples = scenario.examples.find(({ tableBody }) =>
        tableBody.some(({ id }) => id === rowId),
      );
      if (examples) {
        nodes.push(examples.tags);
      }
    }
  }
  return nodes.flatMap((tags) =>
    tags.flatMap((tag) => {
      const read = readTag(tag.name);
      if (read.error !== undefined) {
        return [];
      }
      return [read.remove ? `!${read.name}` : read.name];
    }),
  );
};
