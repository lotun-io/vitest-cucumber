// What main knows of a project's feature files: their plans, made from cached parts.
// - `tagsOf`: a feature file's Gherkin tags (every feature file of a project: `../plugin/tags.ts`),
//   read from its document alone (a quarter of what its whole plan costs);
// - `planOf`: its plan (`./plan.ts`: its test tree, parse errors, Gherkin document and pickles),
//   its test module's (`../nodePlugin.ts`'s transform);
// - `supportFiles`: the `import` option's files, every feature module's;
// - `compatibility`: node mode's, what the support files' `defineSupport` calls say
//   (`../support/compatibility.ts`), every feature module's and the setup file's.
// A feature file's text is its caller's (node mode reads none: Vite reads a module's file, the
// tags' declaration reads the files it declares). Each is cached by the text it's made from
// (`../utils/fileCache.ts`: never wrong), the support files' list and the compatibility once per
// run.
//
// The cache (`./planCache.ts`): only the host says when a part may be another on disk:
// - a Vitest run's start (`../plugin/tags.ts`'s reporter): `cache.clear()`, so every run lists the
//   support files once, whatever happened since the last one (nothing reports it without a
//   watcher);
// - a file event of a watching Vitest (`onFileChange`): a deleted feature file's parts are
//   dropped, the support files are listed again as a file is added or removed, and the
//   compatibility read again as a support file changes; what it gives back is what's left for
//   the host to do (`../plugin/watchReruns.ts`).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { slash } from "../../utils/slash.ts";
import type { Configuration } from "../plugin/options.ts";
import {
  compatibilityOf,
  projectCompatibility,
  type CompatibleLibrary,
  type FoundCompatibility,
} from "../support/compatibility.ts";
import { supportFilesOf } from "../support/supportFiles.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { fileCache } from "../utils/fileCache.ts";
import { tagsOf } from "./featureTags.ts";
import { planOf, type Plan } from "./plan.ts";
import { createPlanCache } from "./planCache.ts";

/** How a file changed, as a watcher names it. */
export type FileChange = "add" | "change" | "unlink";

/**
 * The feature plans of the project at `root`, with the user's `configuration`; its compatibility
 * read only while `readsCompatibility` says so (node mode's plugin, not an extension's).
 */
export const createFeaturePlans = ({
  root,
  configuration: { language, import: imports },
  readsCompatibility = () => false,
}: {
  root: () => string;
  configuration: Pick<Configuration, "language" | "import">;
  readsCompatibility?: () => boolean;
}) => {
  const cache = createPlanCache();
  // What a feature file's text alone decides: kept across runs.
  const tagsByText = cache.keep(fileCache<string[]>());
  const plansByText = cache.keep(fileCache<Plan>());
  const compatibilityByText =
    cache.keep(fileCache<Promise<FoundCompatibility[]>>());
  /** The support files' list, listed once until the cache says otherwise. */
  const supportFiles = cache.single({
    make: () => supportFilesOf(root(), imports),
    same: (a, b) => a.join("\n") === b.join("\n"),
  });
  /** The support code's compatibility (node mode's), read once until the cache says otherwise. */
  const compatibility = cache.single<CompatibleLibrary[]>({
    make: async () => {
      const files = await supportFiles();
      const found = await Promise.all(
        files.map(async (file) => {
          const code = await readFile(file, "utf8");
          return compatibilityByText(slash(file), code, () =>
            compatibilityOf(code, file),
          );
        }),
      );
      return projectCompatibility(found.flat());
    },
    same: (a, b) => a.join("\n") === b.join("\n"),
  });

  /** `file`'s path from the root, with `/`. */
  const uriOf = (file: string) => slash(path.relative(root(), file));

  return {
    /** Feature file `file`'s Gherkin tags, from its text `content`. */
    tagsOf: (file: string, content: string) =>
      tagsByText(slash(file), content, () =>
        tagsOf(content, uriOf(file), language),
      ),
    /** Feature file `file`'s plan, from its text `content`. */
    planOf: (file: string, content: string) =>
      plansByText(slash(file), content, () =>
        planOf(content, uriOf(file), language),
      ),
    /** The support files, absolute, in order. */
    supportFiles,
    /**
     * The libraries the support code is written for too (node mode's `compatibility`); the
     * plugin's error at a `defineSupport` call it can't take.
     */
    compatibility,
    /**
     * A watching Vitest reports `file` added, changed or deleted (`type`): a deleted feature file's
     * parts dropped; a file added or deleted lists the support files again, and
     * `supportFilesChanged` says whether the list is another (every feature module imports the
     * old one); a support file's event (or a list another) reads the compatibility again, where
     * it's read, and `compatibilityChanged` says whether it's another (every feature module holds
     * the old one). A
     * file's own change is Vitest's (a feature file's module, a support file's importers made again).
     */
    onFileChange: async (
      type: FileChange,
      file: string,
    ): Promise<{
      supportFilesChanged: boolean;
      compatibilityChanged: boolean;
    }> => {
      const id = slash(file);
      if (isFeatureFile(id)) {
        if (type === "unlink") {
          tagsByText.drop(id);
          plansByText.drop(id);
        }
        return { supportFilesChanged: false, compatibilityChanged: false };
      }
      if (type === "unlink") {
        compatibilityByText.drop(id);
      }
      const wasSupport = (await supportFiles().catch(() => []))
        .map(slash)
        .includes(id);
      const supportFilesChanged =
        type !== "change" && (await supportFiles.changed());
      const compatibilityChanged =
        readsCompatibility() &&
        (wasSupport || supportFilesChanged) &&
        (await compatibility.changed().catch(() => true));
      return { supportFilesChanged, compatibilityChanged };
    },
    /** The parts' cache: `clear()` at a run's start, `dispose()` as the plugin's Vitest closes. */
    cache,
  };
};

/** A project's feature plans (`createFeaturePlans`). */
export type FeaturePlans = ReturnType<typeof createFeaturePlans>;
