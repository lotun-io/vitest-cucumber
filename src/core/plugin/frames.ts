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
import type { TestProject } from "vitest/node";
import { slash } from "../../utils/slash.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { ownRoot } from "../utils/ownModule.ts";

const require = createRequire(import.meta.url);

/** The folder of the package `name`, if it's installed. */
const packageFolder = (name: string) => {
  try {
    return path.dirname(require.resolve(`${name}/package.json`));
  } catch {
    return undefined;
  }
};

/** A folder as `pluginFolders` has it: with `/`, ending with one. */
const folderPrefix = (folder: string) => `${slash(folder).replace(/\/$/, "")}/`;

/** The plugin's folders, each with `/` and ending with one. */
export const pluginFolders = [
  path.join(ownRoot, "src"),
  path.join(ownRoot, "dist"),
  // The bundled runtime's sources, as its source maps name them.
  path.join(ownRoot, "packages/cucumber-runtime"),
  ...[
    "@lotun/cucumber-runtime",
    "@cucumber/core",
    "@cucumber/cucumber-expressions",
  ].map(packageFolder),
]
  .filter((folder) => folder !== undefined)
  .map((folder) => folderPrefix(folder));

/**
 * Whether `file` (a frame's) is the plugin's: in its folders (`pluginFolders`), or in one of
 * `ownFolders` (a plugin built on this one's own).
 */
export const isPluginFile = (
  file: string,
  ownFolders: readonly string[] = [],
) => {
  const slashed = slash(file);
  return [...pluginFolders, ...ownFolders.map(folderPrefix)].some((folder) =>
    slashed.startsWith(folder),
  );
};

/** Vitest's frame filter (its `onStackTrace` option). */
export type FrameFilter = NonNullable<TestProject["config"]["onStackTrace"]>;

/**
 * The project's `onStackTrace`: a library's frames left out first, wherever they are (`ignored`,
 * `backtrace` or not: Storybook's, where no Storybook Vitest plugin leaves them out), then the
 * user's own (`onStackTrace`: its `false` leaves a frame out), then, unless `backtrace`, ours (a
 * plugin built on this one's own folders, `ownFolders`, the plugin's too). Vitest asks frame by frame, in order,
 * once per error, so each error has a state: `open` (only the user's frames so far), `cut` (past
 * the first internal one, or a feature file's below the first), `keep` (its first frame was
 * internal); an ignored frame never touches it.
 */
export const frameFilterOf = ({
  onStackTrace,
  backtrace,
  ownFolders = [],
  ignored = [],
}: {
  onStackTrace?: FrameFilter | undefined;
  backtrace: boolean;
  ownFolders?: readonly string[];
  ignored?: readonly RegExp[];
}): FrameFilter => {
  const states = new WeakMap<object, "open" | "cut" | "keep">();
  return (error, frame) => {
    if (ignored.some((pattern) => pattern.test(frame.file))) {
      return false;
    }
    if (onStackTrace?.(error, frame) === false) {
      return false;
    }
    if (backtrace) {
      return true;
    }
    const state = states.get(error);
    if (state === "cut" || state === "keep") {
      return state === "keep";
    }
    const internal =
      isPluginFile(frame.file, ownFolders) ||
      (state === "open" && isFeatureFile(frame.file));
    if (!internal) {
      states.set(error, "open");
      return true;
    }
    states.set(error, state === undefined ? "keep" : "cut");
    return state === undefined;
  };
};
