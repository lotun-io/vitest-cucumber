// A project's support files: the `import` option's globs, expanded here (tinyglobby, as Vitest's
// `include`); a folder means its support files, every extension Vite transforms. Each glob's files
// sorted and the globs kept in order: the definitions' order. An empty list loads no support code.
import { glob } from "tinyglobby";

/** The support files inside a folder, by extension. */
const supportFilesGlob = "**/*.@(ts|mts|cts|tsx|js|mjs|cjs|jsx)";

/** The support files of the `import` globs, absolute, from `root`, each once. */
export const supportFilesOf = async (
  root: string,
  globs: readonly string[],
) => {
  const files = await Promise.all(
    globs.map(async (pattern) =>
      (
        await glob([pattern, `${pattern}/${supportFilesGlob}`], {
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
