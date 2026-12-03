// Node mode's plugin (`cucumber()`'s in a project without browser mode): each feature file (`.feature`,
// `.feature.md`: `./utils/featureFile.ts`) is a
// test module (`./feature/featureModule.ts`) whose tests run in the Vitest worker
// (`../worker/node/feature.ts`). Its tests at their Gherkin lines (`includeTaskLocation`), with their
// Gherkin tags (declared on the project: `./plugin/tags.ts`, as it's set up, at each run's start,
// and as a feature file is transformed). Its errors without the plugin's frames (`./plugin/frames.ts`).
// A feature file whose test module can't be made fails with the plugin's error, made again where
// it runs (`./utils/failingModule.ts`): its own (a parse error, a bad tag), the support files that
// can't be listed, else a bug of the plugin's, the error its cause.
import path from "node:path";
import type { Plugin } from "vitest/config";
import type { TestProject } from "vitest/node";
import type { CucumberOptions } from "../types/options.ts";
import type {} from "../types/providedContext.ts";
import { isPluginError, pluginError } from "../utils/errors.ts";
import { slash } from "../utils/slash.ts";
import { featureModule } from "./feature/featureModule.ts";
import { addedTagsOf } from "./feature/gherkinTags.ts";
import { planOf } from "./feature/plan.ts";
import { colorsOf } from "./plugin/colors.ts";
import { frameFilterOf } from "./plugin/frames.ts";
import { configurationOf } from "./plugin/options.ts";
import {
  declareProjectTags,
  declareTagNames,
  runTagsReporter,
} from "./plugin/tags.ts";
import { supportFilesOf } from "./support/supportFiles.ts";
import {
  type ErrorPrinter,
  failingSuiteCode,
  vitestPrinter,
} from "./utils/failingModule.ts";
import { isFeatureFile } from "./utils/featureFile.ts";
import { ownModule } from "./utils/ownModule.ts";
import { withoutQuery } from "./utils/withoutQuery.ts";

export const createNodePlugin = (options: CucumberOptions): Plugin => {
  const configuration = configurationOf(options);
  const { backtrace, dryRun, strict, worldParameters, compatibility } =
    configuration;
  let root = process.cwd();
  /** The plugin's project (`configureVitest`: each project has its own plugin). */
  let ownProject: TestProject | undefined;
  /** How a main error is written into its failing module: Vitest's printer, once there's one. */
  let print: ErrorPrinter = (error) =>
    error instanceof Error ? error.message : String(error);
  return {
    name: "vitest-cucumber:node",
    enforce: "pre",
    apply: (userConfig) => !userConfig.test?.browser?.enabled,
    config: (userConfig) => ({
      test: {
        includeTaskLocation: true,
        // The internal frames left out of a test's error, unless `backtrace` (`./plugin/frames.ts`).
        onStackTrace: frameFilterOf(userConfig.test?.onStackTrace, !backtrace),
      },
    }),
    configResolved: (config) => {
      root = config.root;
    },
    configureVitest: async ({ vitest, project, defineCacheKeyGenerator }) => {
      ownProject = project;
      print = vitestPrinter(vitest, project);
      await declareProjectTags(project, configuration.language);
      // Vitest makes its reporters after `configureVitest`.
      vitest.config.reporters.push(
        runTagsReporter(project, configuration.language),
      );
      project.provide("vitestCucumber", {
        isolate: project.config.isolate,
        colors: colorsOf(vitest),
      });
      // The plugin's setup file first, before the project's own: the real timers saved
      // (`../worker/node/setupFile.ts`).
      project.config.setupFiles.unshift(ownModule("worker/node/setupFile"));
      // A feature module holds the plugin's options and the support files' list, not only its
      // file's text: Vitest's file system module cache must not keep it.
      defineCacheKeyGenerator(({ id }) =>
        isFeatureFile(withoutQuery(id)) ? false : undefined,
      );
    },
    async transform(content, id) {
      const file = withoutQuery(id);
      if (!isFeatureFile(file)) {
        return null;
      }
      const uri = slash(path.relative(root, file));
      try {
        const plan = planOf(content, uri, configuration.language);
        // Its tags, before anything reads its tests (a list starts no run: `./plugin/tags.ts`).
        if (ownProject) {
          declareTagNames(ownProject, addedTagsOf(plan.gherkin?.document));
        }
        const supportFiles = await supportFilesOf(
          root,
          configuration.import,
        ).catch((cause: unknown) => {
          throw pluginError(
            `the support files of the "import" option can't be listed`,
            { cause, stack: "" },
          );
        });
        return featureModule({
          cwd: root,
          file,
          uri,
          content,
          plan,
          options: { dryRun, strict, worldParameters, compatibility },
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
        return { code: failingSuiteCode(shown, print) };
      }
    },
  };
};
