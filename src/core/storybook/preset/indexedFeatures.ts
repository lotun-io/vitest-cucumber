// `storybook dev`: each feature file's index entries as Storybook's index last got them from our
// indexer (`./indexer.ts`), so the plugin tells the index only of a feature whose entries a save
// changed. The plans say which features a file's event may leave out of date (`devWatch.ts`'s
// `staleFeatures`: what their plans read changed), not whether their entries are others: a
// feature added on a stories file makes the other features on it stale (one may now have its
// label), their entries the same unless it does. Each is indexed again (as Storybook would) and
// compared with what Storybook has: only those whose entries are others are invalidated. Storybook
// 10's index loses a file invalidated while it builds an index (`notes/issues.md` 35), which the
// invalidations it didn't need ran into. Main only, Storybook's process.
import type { IndexInput } from "../stories/indexEntries.ts";
import { importPathOf } from "./importPath.ts";

/** What indexing a feature gave: its entries, or the error it threw (its messages: a stack differs by its caller). */
const outcomeOf = async (make: () => Promise<IndexInput[]>) => {
  try {
    const entries = await make();
    return { entries, outcome: JSON.stringify(entries) };
  } catch (error) {
    return { error, outcome: `error: ${messagesOf(error)}` };
  }
};

/** `error`'s name and message, then each cause's (a cause seen before: not again). */
const messagesOf = (error: unknown) => {
  const parts: string[] = [];
  const seen = new Set<unknown>();
  for (
    let current: unknown = error;
    current !== undefined && !seen.has(current);
    current = current instanceof Error ? current.cause : undefined
  ) {
    seen.add(current);
    parts.push(
      current instanceof Error
        ? `${current.name}: ${current.message}`
        : String(current),
    );
  }
  return parts.join("\n");
};

/** Each feature file's index entries as Storybook last got them (by import path), and how they were made. */
export const createIndexedFeatures = () => {
  const indexed = new Map<
    string,
    { make: () => Promise<IndexInput[]>; outcome: string }
  >();
  return {
    /**
     * Feature file `file` indexed for Storybook by `make` (the indexer's call): its entries given
     * back (its error thrown), and kept as what Storybook has, with `make` to index it again.
     */
    index: async (file: string, make: () => Promise<IndexInput[]>) => {
      const made = await outcomeOf(make);
      indexed.set(importPathOf(file), { make, outcome: made.outcome });
      if ("error" in made) {
        throw made.error;
      }
      return made.entries;
    },
    /**
     * Of feature files `files`, the ones whose entries Storybook's index would have others of now:
     * each indexed again and compared with what Storybook last got (one it never got: it is).
     * What's kept stays Storybook's: it's replaced as Storybook indexes the file again.
     */
    changed: async (files: readonly string[]) => {
      const others = await Promise.all(
        files.map(async (file) => {
          const last = indexed.get(importPathOf(file));
          return (
            last === undefined ||
            (await outcomeOf(last.make)).outcome !== last.outcome
          );
        }),
      );
      return files.filter((_, index) => others[index]);
    },
  };
};
