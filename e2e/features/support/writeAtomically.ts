// A project's file saved as an editor saves it: written whole elsewhere, then renamed over the
// file, so a watcher reading it as its event comes never sees it half written (`writeFile`
// empties a file, then writes it: two events on Linux, the first one's read an empty file). For
// the writes a running watcher follows: the kept dev server's (`./storybookDev.ts`), Vitest's in
// watch mode (`./watch.ts`). The temporary file is in this worker's folder (`./harness.ts`'
// `workerDir`), outside the project, on the same disk: a rename, no stray file in the project.
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { workerDir } from "./harness.ts";

/** How often, and how long apart, a rename another process blocks is tried (Windows: `EPERM`). */
const attempts = 10;
const retryDelay = 100;

/** The codes of a rename blocked by another process' open handle (Windows). */
const blocked = new Set(["EPERM", "EACCES", "EBUSY"]);

let written = 0;

/** Writes `text` to `file` atomically (its folder made if it's missing). */
export const writeAtomically = async (file: string, text: string) => {
  await mkdir(path.dirname(file), { recursive: true });
  await mkdir(workerDir, { recursive: true });
  written += 1;
  const temporary = path.join(workerDir, `.atomic-${process.pid}-${written}`);
  await writeFile(temporary, text);
  try {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await rename(temporary, file);
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code ?? "";
        if (!blocked.has(code) || attempt === attempts) {
          throw error;
        }
        await delay(retryDelay);
      }
    }
  } finally {
    await rm(temporary, { force: true });
  }
};
