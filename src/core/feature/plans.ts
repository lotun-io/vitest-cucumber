// What main knows of a project's feature files: their plans, made from cached parts.
// - `tagsOf`: a feature file's Gherkin tags (every feature file of a project: `../plugin/tags.ts`),
//   read from its document alone (a quarter of what its whole plan costs);
// - `planOf`: its plan (`./plan.ts`: its test tree, parse errors, Gherkin document and pickles),
//   its test module's (`../plugin/createPlugin.ts`'s transform); `checkedPlanOf`, the plan a test
//   module can be made of, or its error (`./checkedPlan.ts`);
// - `supportFiles`: the `import` option's files, every feature module's.
// Made of the user's options, cucumber's defaults for the rest (`configuration`: a wrong one
// throws as the plans are made, `../plugin/options.ts`).
// A feature file's text is its caller's (node mode reads none: Vite reads a module's file, the
// tags' declaration reads the files it declares). Each is cached by the text it's made from
// (`../utils/fileCache.ts`: never wrong), the support files' list once per run.
//
// The cache (`./planCache.ts`): only the host says when a part may be another on disk:
// - a Vitest run's start (`../plugin/tags.ts`'s reporter): `cache.clear()`, so every run lists the
//   support files once, whatever happened since the last one (nothing reports it without a
//   watcher);
// - a file event of a watching Vitest (`onFileChange`): a deleted feature file's parts are
//   dropped, and the support files are listed again as a file is added or removed; what it
//   gives back is what's left for the host to do (`../plugin/watchReruns.ts`).
import path from "node:path";
import type { CucumberOptions } from "../../types/options.ts";
import { slash } from "../../utils/slash.ts";
import { configurationOf } from "../plugin/options.ts";
import { supportFilesOf } from "../support/supportFiles.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { fileCache } from "../utils/fileCache.ts";
import { checkedPlan } from "./checkedPlan.ts";
import { tagsOf } from "./featureTags.ts";
import { planOf, type Plan } from "./plan.ts";
import { createPlanCache } from "./planCache.ts";

/** How a file changed, as a watcher names it. */
export type FileChange = "add" | "change" | "unlink";

/** The feature plans of the project at `root`, with the user's `options` (a wrong one throws). */
export const createFeaturePlans = ({
  root,
  options,
}: {
  root: () => string;
  options: CucumberOptions;
}) => {
  const configuration = configurationOf(options);
  const { language, import: imports } = configuration;
  const cache = createPlanCache();
  // What a feature file's text alone decides: kept across runs.
  const tagsByText = cache.keep(fileCache<string[]>());
  const plansByText = cache.keep(fileCache<Plan>());
  /** The support files' list, listed once until the cache says otherwise. */
  const supportFiles = cache.single({
    make: () => supportFilesOf(root(), imports),
    same: (a, b) => a.join("\n") === b.join("\n"),
  });

  /** `file`'s path from the root, with `/`. */
  const uriOf = (file: string) => slash(path.relative(root(), file));

  /** Feature file `file`'s plan, from its text `content`. */
  const planOfFile = (file: string, content: string) =>
    plansByText(slash(file), content, () =>
      planOf(content, uriOf(file), language),
    );

  return {
    /** The user's options, cucumber's defaults for the rest. */
    configuration,
    /** Feature file `file`'s path from the root, with `/` (its `uri`). */
    uriOf,
    /** Feature file `file`'s Gherkin tags, from its text `content`. */
    tagsOf: (file: string, content: string) =>
      tagsByText(slash(file), content, () =>
        tagsOf(content, uriOf(file), language),
      ),
    /** Feature file `file`'s plan, from its text `content`. */
    planOf: planOfFile,
    /**
     * Feature file `file`'s plan, from its text `content`, if a test module can be made of it
     * (`./checkedPlan.ts`): thrown, the plugin's error, if not.
     */
    checkedPlanOf: (file: string, content: string) =>
      checkedPlan(uriOf(file), file, planOfFile(file, content)),
    /** The support files, absolute, in order. */
    supportFiles,
    /**
     * A watching Vitest reports `file` added, changed or deleted (`type`): a deleted feature file's
     * parts dropped; a file added or deleted lists the support files again, and
     * `supportFilesChanged` says whether the list is another (every feature module imports the
     * old one). A file's own change is Vitest's (a feature file's module, a support file's
     * importers made again).
     */
    onFileChange: async (
      type: FileChange,
      file: string,
    ): Promise<{ supportFilesChanged: boolean }> => {
      const id = slash(file);
      if (isFeatureFile(id)) {
        if (type === "unlink") {
          tagsByText.drop(id);
          plansByText.drop(id);
        }
        return { supportFilesChanged: false };
      }
      return {
        supportFilesChanged:
          type !== "change" && (await supportFiles.changed()),
      };
    },
    /** The parts' cache: `clear()` at a run's start, `dispose()` as the plugin's Vitest closes. */
    cache,
  };
};

/** A project's feature plans (`createFeaturePlans`). */
export type FeaturePlans = ReturnType<typeof createFeaturePlans>;
