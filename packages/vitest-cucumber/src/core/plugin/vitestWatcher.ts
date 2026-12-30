// Files as a watching Vitest sees them added, changed or deleted: its root server's watcher
// (`vitest.vite.watcher`), not Vite's `watchChange` hook. A project's server never watches
// (Vitest's `vitest:project` plugin sets `server.watch` to null: "the top-level server owns the
// watcher"), so a plugin in `test.projects` would get no `watchChange`. Listened to as its Vitest
// opens (`./pluginProject.ts`: once a project, however many browser instances it has), and only
// while it watches (`vitest run` has no watcher to listen to). It watches its own root: the folders of
// the support files outside it are added (`../utils/foldersToWatch.ts`). Main only.
import type { Vitest } from "vitest/node";
import type { FileChange } from "../feature/plans.ts";
import { watchFolders } from "../utils/foldersToWatch.ts";

/** What a listener is told: how a file changed, and its path (as the watcher gives it). */
type FileChangeListener = (type: FileChange, file: string) => void;

/** A watching Vitest, as this reads it. */
export type WatchedVitest = Pick<Vitest, "config" | "vite">;

/**
 * Tells `listener` every file `vitest`'s watcher reports, if it watches: those in the folders of
 * `globs` (from the project's `root`) too, wherever they are.
 */
export const watchVitest = (
  vitest: WatchedVitest,
  {
    root,
    globs,
    listener,
  }: { root: string; globs: readonly string[]; listener: FileChangeListener },
) => {
  if (!vitest.config.watch) {
    return;
  }
  watchFolders({ server: vitest.vite, root, globs });
  for (const type of ["add", "change", "unlink"] as const) {
    vitest.vite.watcher.on(type, (file) => {
      listener(type, file);
    });
  }
};
