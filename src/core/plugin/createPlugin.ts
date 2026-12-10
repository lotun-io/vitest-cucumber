// The plugin (`cucumber()`'s), its mode the project's: browser mode with `test.browser.enabled`
// (`../browserMode.ts`), else node mode (`../nodeMode.ts`), each giving its own (`PluginMode`), read
// in the `config` hook, Vitest's command line options merged in by then (`--browser`; a plugin's
// `apply` sees the config file's alone). Each feature file (`.feature`, `.feature.md`:
// `../utils/featureFile.ts`) is a test module (`../feature/featureModule.ts`) whose tests run in
// the mode's host (its feature runtime: `../../worker/node/feature.ts`,
// `../../worker/browser/feature.ts`). Its tests at their Gherkin lines (`includeTaskLocation`), with
// their Gherkin tags (declared on the project: `./tags.ts`, as it's set up, at each run's start, and
// as a feature file is transformed). Its errors without the plugin's frames (`./frames.ts`).
// What it knows of the feature files, their plans (`../feature/plans.ts`), cached by their texts,
// the support files listed once per run (`./runStart.ts`: each run's start reads the disk again,
// its feature modules made again); in watch mode, a support file added or deleted reruns every
// feature file (`./watchReruns.ts`), the rest Vitest's.
// A feature file whose test module can't be made fails with the plugin's error, made again where
// it runs (`../utils/failingModule.ts`): its own (a parse error, a bad tag), the support files that
// can't be listed, else a bug of the plugin's, the error its cause.
// A plugin built on this one (`./extension.ts`: Storybook's story tests) gives each feature file's
// test module itself, and what it reads beyond the file's text: its file events, its tests' tags.
// One instance runs a project (`./instances.ts`): a plain one steps aside for an extension's there,
// its hooks doing nothing from `configResolved` on.
import path from "node:path";
import {
  mergeConfig,
  type Plugin,
  type ViteUserConfig as UserConfig,
} from "vitest/config";
import type { TestProject } from "vitest/node";
import type { CucumberOptions } from "../../types/options.ts";
import type {} from "../../types/providedContext.ts";
import { isPluginError, pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";
import { browserMode } from "../browserMode.ts";
import { checkedPlan, featureModule } from "../feature/featureModule.ts";
import { addedTagsOf } from "../feature/gherkinTags.ts";
import { createFeaturePlans, type FileChange } from "../feature/plans.ts";
import { nodeMode } from "../nodeMode.ts";
import { failingSuiteCode } from "../utils/failingModule.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import { withoutQuery } from "../utils/withoutQuery.ts";
import { colorsOf } from "./colors.ts";
import type { PluginExtension } from "./extension.ts";
import { handling } from "./fileEvents.ts";
import { frameFilterOf } from "./frames.ts";
import { type InstanceMark, markedApi, runsProject } from "./instances.ts";
import { type Configuration, configurationOf } from "./options.ts";
import { runStartReporter } from "./runStart.ts";
import { declareProjectTags, declareTagNames, type TagsOf } from "./tags.ts";
import { createVitestState } from "./vitestState.ts";
import { watchVitest } from "./vitestWatcher.ts";
import { rerunEveryFeature, rerunFeatures } from "./watchReruns.ts";

/** What a mode gives the plugin. */
export interface PluginMode {
  /** The mode's feature runtime, which each feature module imports (one of the plugin's modules). */
  runtime: string;
  /** The plugin's setup file in the mode, first in the project's `setupFiles`. */
  setupFile: string;
  /** The mode's own config, beyond every mode's. */
  config?: (configuration: Configuration) => UserConfig;
  /** What the mode does with the resolved config (its part of it). */
  configResolved?: (config: { server: { fs: { allow: string[] } } }) => void;
}

/**
 * The plugin, with the user's `options` (a wrong one throws here); its feature modules
 * `extension`'s, if it's given one (`./extension.ts`).
 */
export const createPlugin = (
  options: CucumberOptions,
  extension?: PluginExtension,
): Plugin[] => {
  const configuration = configurationOf(options);
  /** The project's mode, read in the `config` hook. */
  let mode = nodeMode;
  const mark: InstanceMark = {
    owner: extension?.packageName ?? "cucumber()",
    extended: extension !== undefined,
  };
  /** Whether this instance runs its project (`./instances.ts`), read in `configResolved`. */
  let runs = true;
  const { backtrace, dryRun, strict, worldParameters } = configuration;
  let root = process.cwd();
  /** Whether the project reads its support code's compatibility: node mode's, not an extension's. */
  const readsCompatibility = () => mode === nodeMode && !extension;
  /** What the plugin knows of the feature files (`../feature/plans.ts`). */
  const plans = createFeaturePlans({
    root: () => root,
    configuration,
    readsCompatibility,
  });
  /**
   * The support code's compatibility, where the project reads it: none if it can't be read (the
   * feature modules throw its error).
   */
  const compatibilityOfRun = async () =>
    readsCompatibility() ? await plans.compatibility().catch(() => []) : [];
  const extended = extension?.setUp({
    root: () => root,
    configuration,
    plans,
  });
  /** Every tag a feature file's tests may have: its Gherkin tags, and the extension's. */
  const tagsOf: TagsOf = (file, content) => {
    const tags = plans.tagsOf(file, content);
    return extended?.declaredTagsOf?.(file, tags) ?? tags;
  };
  /**
   * A watching Vitest's file event: the plans told; the support files' list or the compatibility
   * another, every feature file rerun (their modules hold the old one); the feature files the
   * extension says are out of date, rerun.
   */
  const fileChanged = async (type: FileChange, file: string) => {
    const { supportFilesChanged, compatibilityChanged } =
      await plans.onFileChange(type, file);
    if (supportFilesChanged || compatibilityChanged) {
      await rerunEveryFeature(vitestState.current());
    }
    const stale =
      (await extended?.onFileChange?.(type, file, supportFilesChanged)) ?? [];
    rerunFeatures(vitestState.current(), stale);
  };
  /**
   * The Vitest the plugin serves and its projects there, while it's open (`./vitestState.ts`):
   * a watching one's file events listened to as it opens (`./vitestWatcher.ts`), the plans'
   * cache dropped as it closes.
   */
  const vitestState = createVitestState({
    opened: (vitest) => {
      watchVitest(vitest, (type, file) => {
        // Its handling followed (`./fileEvents.ts`: the e2e harness waits for it).
        void handling(
          fileChanged(type, file).catch((error: unknown) => {
            vitest.logger.error(error);
          }),
        );
      });
    },
    closed: () => {
      plans.cache.dispose();
    },
  });
  /** The plugin's project (`configureVitest`: each project has its own plugin). */
  let ownProject: TestProject | undefined;
  const plugin: Plugin = {
    name: "vitest-cucumber",
    enforce: "pre",
    api: markedApi(mark),
    config: (userConfig) => {
      mode = userConfig.test?.browser?.enabled ? browserMode : nodeMode;
      return mergeConfig(
        mergeConfig(
          {
            test: {
              includeTaskLocation: true,
              // The internal frames left out of a test's error, unless `backtrace`
              // (`./frames.ts`): the extension's too.
              onStackTrace: frameFilterOf({
                onStackTrace: userConfig.test?.onStackTrace,
                backtrace,
                ownFolders: extension ? [extension.folder] : [],
              }),
            },
          },
          mode.config?.(configuration) ?? {},
        ),
        // The extension's browser modules, loaded by path, never pre-bundled (one copy of each).
        extension && mode === browserMode
          ? { optimizeDeps: { exclude: [extension.packageName] } }
          : {},
      );
    },
    configResolved: (config) => {
      // What the `config` hook added, an instance stepping aside too, is what the one running the
      // project adds (but its `import` globs as Vite's scanner's entries: a package pre-bundled more).
      runs = runsProject(mark, config.plugins);
      if (!runs) {
        return;
      }
      root = config.root;
      mode.configResolved?.(config);
      // The extension's folder served to a page too.
      const folder = extension && slash(extension.folder);
      if (folder && !config.server.fs.allow.includes(folder)) {
        config.server.fs.allow.push(folder);
      }
    },
    configureVitest: async ({ vitest, project, defineCacheKeyGenerator }) => {
      if (!runs) {
        return;
      }
      ownProject = project;
      vitestState.add(vitest, project);
      await declareProjectTags(project, tagsOf);
      /** What the workers get, the compatibility read again (each run's start: before its workers). */
      const provide = async () => {
        project.provide("vitestCucumber", {
          isolate: project.config.isolate,
          colors: colorsOf(vitest),
          compatibility: await compatibilityOfRun(),
          maxWorkers: project.config.maxWorkers,
        });
      };
      await provide();
      // Vitest makes its reporters after `configureVitest`.
      vitest.config.reporters.push(
        runStartReporter(project, plans, tagsOf, provide),
      );
      // The plugin's setup file first, before the project's own: the real timers saved (node mode's
      // with the support code's compatibility naming cucumber: its `world` and `context` made the
      // plugin's, `../../worker/node/setupFile.ts`).
      project.config.setupFiles.unshift(mode.setupFile);
      // A feature module holds the plugin's options and the support files' list, not only its
      // file's text: Vitest's file system module cache must not keep it.
      defineCacheKeyGenerator(({ id }) =>
        isFeatureFile(withoutQuery(id)) ? false : undefined,
      );
    },
    async transform(content, id) {
      const file = withoutQuery(id);
      if (!runs || !isFeatureFile(file)) {
        return null;
      }
      const uri = slash(path.relative(root, file));
      try {
        const plan = plans.planOf(file, content);
        // Its tags, before anything reads its tests (a list starts no run: `./tags.ts`).
        if (ownProject) {
          declareTagNames(ownProject, addedTagsOf(plan.gherkin?.document));
        }
        const supportFiles = await plans
          .supportFiles()
          .catch((cause: unknown) => {
            throw pluginError(
              `the support files of the "import" option can't be listed`,
              { cause, stack: "" },
            );
          });
        const options = { dryRun, strict, worldParameters };
        if (extended) {
          const checked = checkedPlan(uri, file, plan);
          const { code, map, tags } = await extended.featureModule({
            file,
            uri,
            content,
            plan: checked,
            feature: { cwd: root, uri, gherkin: checked.gherkin, options },
            supportFiles,
          });
          if (ownProject && tags) {
            declareTagNames(ownProject, tags);
          }
          return { code, map: map ?? null };
        }
        return featureModule({
          runtime: mode.runtime,
          cwd: root,
          file,
          uri,
          content,
          plan,
          options: readsCompatibility()
            ? { ...options, compatibility: await plans.compatibility() }
            : options,
          supportFiles,
        });
      } catch (error) {
        // The plugin's own error, else a bug of its (the error its cause).
        const shown = isPluginError(error)
          ? error
          : pluginError(`${uri}'s test module can't be made`, {
              cause: error,
              stack: "",
              internal: true,
            });
        const code = failingSuiteCode(shown, ownProject?.config.onStackTrace);
        return { code: extended?.failingModule?.(code) ?? code };
      }
    },
  };
  return [plugin, ...(extended?.plugins ?? [])];
};
