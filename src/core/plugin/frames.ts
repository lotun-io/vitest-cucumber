// A test's error printed without the frames below the user's code, as cucumber's
// `filterStacktraces` does (unless `backtrace`). Internal frames are the plugin's (`src/`, `dist/`),
// its runtime's (`@lotun/cucumber-runtime`: from the workspace while developed; once published,
// bundled into `dist/`, its source maps naming `packages/cucumber-runtime/src/` in the plugin's
// folder) and the cucumber packages the runtime runs on, which call the user's code
// (`@cucumber/core`; `@cucumber/cucumber-expressions`: a parameter type's transformer). An error
// whose first frame is internal (the runtime's timeout, a bug of the plugin's) is kept whole. A
// feature file's frame below the first is the feature module's own code (its support files'
// import: a feature file has no code of the user's, its one frame a step's line, put first:
// `../../worker/errors/stacks.ts`), cut there too. Main only: Vitest's printer asks it
// (`onStackTrace`).
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";
import { slash } from "../../utils/slash.ts";
import { isFeatureFile } from "../utils/featureFile.ts";

const require = createRequire(import.meta.url);

/** The folder of the package `name`, if it's installed. */
const packageFolder = (name: string) => {
  try {
    return path.dirname(require.resolve(`${name}/package.json`));
  } catch {
    return undefined;
  }
};

/** This package's folder (this module: `src/core/plugin/`, or `dist/core/plugin/` once built). */
const ownFolder = fileURLToPath(new URL("../../../", import.meta.url));

/** A folder as `internalFolders` has it: with `/`, ending with one. */
const folderPrefix = (folder: string) => `${slash(folder).replace(/\/$/, "")}/`;

/** The internal folders, each with `/` and ending with one. */
export const internalFolders = [
  path.join(ownFolder, "src"),
  path.join(ownFolder, "dist"),
  // The bundled runtime's sources, as its source maps name them.
  path.join(ownFolder, "packages/cucumber-runtime"),
  ...[
    "@lotun/cucumber-runtime",
    "@cucumber/core",
    "@cucumber/cucumber-expressions",
  ].map(packageFolder),
]
  .filter((folder) => folder !== undefined)
  .map((folder) => folderPrefix(folder));

/** Whether `file` (a frame's) is internal: in the plugin's folders, or in one of `others`. */
export const isInternalFile = (
  file: string,
  others: readonly string[] = [],
) => {
  const slashed = slash(file);
  return [...internalFolders, ...others.map(folderPrefix)].some((folder) =>
    slashed.startsWith(folder),
  );
};

/** Vitest's frame filter (its `onStackTrace` option). */
type FrameFilter = NonNullable<TestProject["config"]["onStackTrace"]>;

/**
 * The project's `onStackTrace`: the user's own first (its `false` leaves a frame out), then, if
 * `filtering`, ours (a plugin built on this one's folder, `others`, internal too). Vitest asks frame by frame, in order, once per error, so each error has a
 * state: `open` (only the user's frames so far), `cut` (past the first internal one, or a feature
 * file's below the first), `keep` (its first frame was internal).
 */
export const frameFilterOf = (
  onStackTrace: FrameFilter | undefined,
  filtering: boolean,
  others: readonly string[] = [],
): FrameFilter => {
  const states = new WeakMap<object, "open" | "cut" | "keep">();
  return (error, frame) => {
    if (onStackTrace?.(error, frame) === false) {
      return false;
    }
    if (!filtering) {
      return true;
    }
    const state = states.get(error);
    if (state === "cut" || state === "keep") {
      return state === "keep";
    }
    const internal =
      isInternalFile(frame.file, others) ||
      (state === "open" && isFeatureFile(frame.file));
    if (!internal) {
      states.set(error, "open");
      return true;
    }
    states.set(error, state === undefined ? "keep" : "cut");
    return state === undefined;
  };
};
