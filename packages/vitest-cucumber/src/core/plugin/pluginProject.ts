// What the plugin keeps of one project it runs (`./createPlugin.ts` makes one per resolved config):
// its root, its mode, the plans of its feature files (`../feature/plans.ts`), its extension's hooks
// (`./extension.ts`), and, while its Vitest is open, its Vitest projects (one, or one per browser
// instance). Nothing of a project is kept anywhere else, so one `cucumber()` in several projects'
// plugins runs each with its own support code, in its own mode.
// Its set-up (`configureVitest`): its tags declared (`./tags.ts`), each run's start
// (`./runStart.ts`), the mode's reporter, what its workers are told, the mode's setup file. Its feature files' test
// modules (`featureModule`): one that can't be made fails with the plugin's error, made again where
// it runs (`../feature/failingModule.ts`): its own (a parse error, a bad tag), the support files that
// can't be listed, else a bug of the plugin's, the error its cause. In watch mode, a support file
// added or deleted reruns every feature file (`./watchReruns.ts`), the rest Vitest's. Main only.
import type { TestProject, Vitest } from "vitest/node";
import type { CucumberOptions } from "../../types/options.ts";
import type {} from "../../types/providedContext.ts";
import { isPluginError, pluginError } from "../../utils/errors.ts";
import { failingSuiteCode } from "../feature/failingModule.ts";
import { featureModule } from "../feature/featureModule.ts";
import { addedTagsOf } from "../feature/gherkinTags.ts";
import { createFeaturePlans, type FileChange } from "../feature/plans.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { colorsOf } from "./colors.ts";
import type { PluginMode } from "./createPlugin.ts";
import type { PluginExtension } from "./extension.ts";
import { handling } from "./fileEvents.ts";
import type { FrameFilter } from "./frames.ts";
import { runStartReporter } from "./runStart.ts";
import { declareProjectTags, declareTagNames, type TagsOf } from "./tags.ts";
import { watchVitest } from "./vitestWatcher.ts";
import { rerunEveryFeature, rerunFeatures } from "./watchReruns.ts";

/** What Vitest gives a plugin's `configureVitest`, as a project is set up by it. */
interface VitestSetup {
  vitest: Vitest;
  project: TestProject;
  defineCacheKeyGenerator: (
    generator: (context: { id: string }) => false | undefined,
  ) => void;
}

/** The project at `root`, run in `mode` with the user's `options` (and the plugin's `extension`). */
export const createPluginProject = ({
  root,
  mode,
  options,
  extension,
  onStackTrace,
  env,
}: {
  root: string;
  mode: PluginMode;
  options: CucumberOptions;
  extension: PluginExtension | undefined;
  /** The project's stack filter (`./frames.ts`). */
  onStackTrace: FrameFilter;
  /** Its environment variables, for the extension. */
  env: Readonly<Record<string, unknown>>;
}) => {
  const plans = createFeaturePlans({ root: () => root, options });
  const {
    dryRun,
    strict,
    worldParameters,
    import: imports,
  } = plans.configuration;
  const extended = extension?.setUp({ root: () => root, env, plans });
  /** Its Vitest, while it's open. */
  let openVitest: Vitest | undefined;
  /** Its projects there: one, or one per browser instance. */
  const testProjects = new Set<TestProject>();

  /** Every tag a feature file's tests may have: its Gherkin tags, and the extension's. */
  const tagsOf: TagsOf = (file, content) => {
    const tags = plans.tagsOf(file, content);
    return extended?.declaredTagsOf?.(file, tags) ?? tags;
  };
  const declareTests = (tags: readonly string[]) => {
    for (const project of testProjects) {
      declareTagNames(project, tags);
    }
  };

  /**
   * The test module of feature file `file` that fails with `error`: the plugin's own, else a bug of
   * its (the error its cause).
   */
  const failingCode = (error: unknown, file: string) =>
    failingSuiteCode(
      isPluginError(error)
        ? error
        : pluginError(`${plans.uriOf(file)}'s test module can't be made`, {
            cause: error,
            stack: "",
            internal: true,
          }),
      onStackTrace,
    );

  /**
   * A watching Vitest's file event: the plans told; the support files' list another, every
   * feature file rerun (their modules import the old one); the feature files the extension says
   * are out of date, rerun.
   */
  const fileChanged = async (type: FileChange, file: string) => {
    const { supportFilesChanged } = await plans.onFileChange(type, file);
    if (supportFilesChanged) {
      await rerunEveryFeature(openVitest, testProjects);
    }
    const stale = await extended?.onFileChange?.(
      type,
      file,
      supportFilesChanged,
      openVitest?.watcher.changedTests ?? new Set(),
    );
    rerunFeatures(openVitest, stale ?? []);
  };

  /** Its Vitest open: a watching one's file events listened to (`./vitestWatcher.ts`). */
  const opened = (vitest: Vitest) => {
    openVitest = vitest;
    vitest.onClose(() => {
      openVitest = undefined;
    });
    watchVitest(vitest, {
      root,
      globs: imports,
      listener: (type, file) => {
        // Its handling followed (`./fileEvents.ts`: the e2e harness waits for it).
        void handling(
          fileChanged(type, file).catch((error: unknown) => {
            vitest.logger.error(error);
          }),
        );
      },
    });
  };

  return {
    configureVitest: async ({
      vitest,
      project,
      defineCacheKeyGenerator,
    }: VitestSetup) => {
      /** Whether it's the first of its projects: its other browser instances come after. */
      const isFirst = testProjects.size === 0;
      if (isFirst) {
        opened(vitest);
      }
      testProjects.add(project);
      await declareProjectTags(project, tagsOf);
      // Vitest makes its reporters after `configureVitest`.
      vitest.config.reporters.push(runStartReporter(project, plans, tagsOf));
      const reporter = mode.reporter?.(project);
      if (reporter) {
        vitest.config.reporters.push(reporter);
      }
      project.provide("vitestCucumber", {
        isolate: project.config.isolate,
        colors: colorsOf(vitest),
        maxWorkers: project.config.maxWorkers,
      });
      // The plugin's setup file first, before the project's own: the real timers saved.
      project.config.setupFiles.unshift(mode.setupFile);
      // A feature module holds the plugin's options and the support files' list, not only its
      // file's text: Vitest's file system module cache must not keep it.
      defineCacheKeyGenerator(({ id }) =>
        isFeatureFile(id) ? false : undefined,
      );
      if (isFirst) {
        extended?.configureVitest?.({ vitest, project });
      }
    },
    /** Feature file `file`'s test module, from its text `content`. */
    featureModule: async (content: string, file: string) => {
      const uri = plans.uriOf(file);
      try {
        const plan = plans.planOf(file, content);
        // Its tags, before anything reads its tests (a list starts no run: `./tags.ts`).
        declareTests(addedTagsOf(plan.gherkin?.document));
        const supportFiles = await plans
          .supportFiles()
          .catch((cause: unknown) => {
            throw pluginError(
              `the support files of the "import" option can't be listed`,
              { cause, stack: "" },
            );
          });
        const runOptions = { dryRun, strict, worldParameters };
        const checked = plans.checkedPlanOf(file, content);
        if (extended) {
          const { code, map, tags } = await extended.featureModule({
            file,
            uri,
            content,
            plan: checked,
            feature: {
              cwd: root,
              uri,
              gherkin: checked.gherkin,
              options: runOptions,
            },
            supportFiles,
          });
          declareTests(tags ?? []);
          return { code, map: map ?? null };
        }
        return featureModule({
          runtime: mode.runtime,
          cwd: root,
          file,
          uri,
          content,
          plan: checked,
          options: runOptions,
          supportFiles,
        });
      } catch (error) {
        return { code: failingCode(error, file) };
      }
    },
  };
};

/** A project the plugin runs (`createPluginProject`). */
export type PluginProject = ReturnType<typeof createPluginProject>;
