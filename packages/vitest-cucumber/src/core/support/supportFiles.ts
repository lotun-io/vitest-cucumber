// A project's support files: the `import` option's globs, expanded here (tinyglobby, as Vitest's
// `include`); a folder means its support files, every extension Vite transforms. Each glob's files
// sorted and the globs kept in order: the definitions' order. A negated glob (`!old/**`; a folder,
// everything in it) leaves its files out of every other one's, wherever it's written: each glob is
// expanded alone, so it's given them all. An empty list loads no support code. Main only.
import { glob } from "tinyglobby";
import { isNegated } from "../utils/negatedGlob.ts";

/** The support files inside a folder, by extension. */
const supportFilesGlob = "**/*.@(ts|mts|cts|tsx|js|mjs|cjs|jsx)";

/** The support files of the `import` globs, absolute, from `root`, each once. */
export const supportFilesOf = async (
  root: string,
  globs: readonly string[],
) => {
  const negated = globs
    .filter(isNegated)
    .flatMap((pattern) => [pattern, `${pattern}/**`]);
  const files = await Promise.all(
    globs
      .filter((pattern) => !isNegated(pattern))
      .map(async (pattern) =>
        (
          await glob([pattern, `${pattern}/${supportFilesGlob}`, ...negated], {
            cwd: root,
            absolute: true,
            dot: true,
            expandDirectories: false,
          })
        ).sort(),
      ),
  );
  return [...new Set(files.flat())];
};
