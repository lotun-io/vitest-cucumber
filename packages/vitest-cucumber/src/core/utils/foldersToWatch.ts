// The folders of a project's globs that a Vite server doesn't watch: it watches its own root and the
// files it loaded, so a file added elsewhere (a monorepo's other package) tells nobody. Added to its
// watcher by `watchFolders`: Vitest's (`../plugin/vitestWatcher.ts`), and `storybook dev`'s (the
// addon's). For as long as the server runs: it closes its watcher, and one that restarts has another.
// A glob's folder is all of it before its first part with a wildcard, so `../*/features` is every
// folder next to the root; Vite's watcher leaves out `node_modules` and `.git`. A folder added that is
// deleted, then made again, isn't watched any more (chokidar's), those in it are. Main only.
import path from "node:path";
import { isDynamicPattern } from "tinyglobby";
import type { Vitest } from "vitest/node";
import { isNegated } from "./negatedGlob.ts";

/** Whether `file` is `folder`, or in it. */
const isInside = (folder: string, file: string) => {
  const from = path.relative(folder, file);
  return (
    from !== ".." && !from.startsWith(`..${path.sep}`) && !path.isAbsolute(from)
  );
};

/** What `glob` has before its first part with a wildcard, as a path (its escapes read). */
const fixedPart = (glob: string) => {
  const parts = glob.split("/");
  const wildcard = parts.findIndex((part) => isDynamicPattern(part));
  return parts
    .slice(0, wildcard === -1 ? parts.length : wildcard)
    .join("/")
    .replace(/\\(.)/g, "$1");
};

/**
 * The folder of each of `globs` (from `root`; a negated one has none) that `filter` takes. A glob
 * without wildcards is its own, a file or a folder. One twice, or in another one, is fine: the watcher
 * tells of a file once.
 */
export const foldersToWatch = ({
  root,
  globs,
  filter,
}: {
  root: string;
  globs: readonly string[];
  filter: (folder: string) => boolean;
}) =>
  globs
    .filter((glob) => !isNegated(glob))
    .map((glob) => path.resolve(root, fixedPart(glob)))
    .filter(filter);

/** Has `server` watch the folders of `globs` (from `root`) that are outside its own root. */
export const watchFolders = ({
  server,
  root,
  globs,
}: {
  /** Typed as Vitest's own Vite server: the package has no `vite`, whose types its build would pack. */
  server: Pick<Vitest["vite"], "config" | "watcher">;
  root: string;
  globs: readonly string[];
}) => {
  server.watcher.add(
    foldersToWatch({
      root,
      globs,
      filter: (folder) => !isInside(server.config.root, folder),
    }),
  );
};
