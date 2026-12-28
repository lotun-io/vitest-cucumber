// The plugin (`cucumber()`'s), its mode the project's: browser mode with `test.browser.enabled`
// (`../browserMode.ts`), else node mode (`../nodeMode.ts`), each giving its own (`PluginMode`),
// Vitest's command line options merged in by then (`--browser`; a plugin's `apply` sees the config
// file's alone). Each feature file (`.feature`, `.feature.md`: `../utils/featureFile.ts`) is a test
// module (`../feature/featureModule.ts`) whose tests run in the mode's host (its feature runtime:
// `../../worker/node/feature.ts`, `../../worker/browser/feature.ts`). Its tests at their Gherkin
// lines (`includeTaskLocation`), its errors without the plugin's frames (`./frames.ts`).
// The plugin keeps nothing of a project itself: one `cucumber()` can be in several projects'
// plugins, its hooks called for each. What it runs is made per project as its config is resolved
// (`./pluginProject.ts`), kept by that config: the one object every hook has of its project
// (`configResolved`'s, the Vitest project's server's, a transform's environment's top one; a
// browser project's instances share theirs). A closed Vitest's configs are gone, and theirs with
// them: a restart resolves its own.
// A plugin built on this one (`./extension.ts`: Storybook's story tests) gives each feature file's
// test module itself, and what it reads beyond the file's text: its file events, its tests' tags.
// One instance runs a project (`./instances.ts`): a plain one steps aside for an extension's there,
// and has no project of that config. Main only.
import {
  mergeConfig,
  type Plugin,
  type ViteUserConfig as UserConfig,
} from "vitest/config";
import type { Configuration, CucumberOptions } from "../../types/options.ts";
import { packageName, transformedPlugin } from "../../utils/names.ts";
import { browserMode } from "../browserMode.ts";
import { nodeMode } from "../nodeMode.ts";
import { isFeatureFile } from "../utils/featureFile.ts";
import type { PluginExtension } from "./extension.ts";
import { frameFilterOf } from "./frames.ts";
import { markedApi, runsProject, type InstanceMark } from "./instances.ts";
import { configurationOf } from "./options.ts";
import { createPluginProject, type PluginProject } from "./pluginProject.ts";

/** What a mode gives the plugin. */
export interface PluginMode {
  /** The mode's feature runtime, which each feature module imports (one of the plugin's modules). */
  runtime: string;
  /** The plugin's setup file in the mode, first in the project's `setupFiles`. */
  setupFile: string;
  /** The mode's own config, beyond every mode's (`extension`'s too, if the plugin has one). */
  config?: (
    configuration: Configuration,
    extension?: PluginExtension,
  ) => UserConfig;
  /** What the mode does with the resolved config (its part of it; `extension`'s too). */
  configResolved?: (
    config: { server: { fs: { allow: string[] } } },
    extension?: PluginExtension,
  ) => void;
}

/** The mode of a project's `config` (Vitest's command line options merged in). */
const modeOf = (config: {
  test?: { browser?: { enabled?: boolean } };
}): PluginMode => (config.test?.browser?.enabled ? browserMode : nodeMode);

/**
 * The plugin, with the user's `options` (a wrong one throws here); its feature modules
 * `extension`'s, if it's given one (`./extension.ts`).
 */
export const createPlugin = (
  options: CucumberOptions,
  extension?: PluginExtension,
): Plugin[] => {
  const configuration = configurationOf(options);
  const mark: InstanceMark = {
    owner: extension?.packageName ?? "cucumber()",
    extended: extension !== undefined,
  };
  /** Each project this instance runs, by its resolved config. */
  const projects = new WeakMap<object, PluginProject>();

  const plugin: Plugin = {
    name: packageName,
    enforce: "pre",
    api: markedApi(mark),
    config: (userConfig) =>
      mergeConfig(
        { test: { includeTaskLocation: true } },
        // The mode's: in browser mode, the extension's browser modules never pre-bundled.
        modeOf(userConfig).config?.(configuration, extension) ?? {},
      ),
    configResolved: (config) => {
      // What the `config` hook added, an instance stepping aside too, is what the one running the
      // project adds (but its `import` globs as Vite's scanner's entries: a package pre-bundled more).
      if (!runsProject(mark, config.plugins)) {
        return;
      }
      const mode = modeOf(config);
      // The mode's: in browser mode, the extension's folder served to a page too.
      mode.configResolved?.(config, extension);
      // The internal frames left out of a test's error, unless `backtrace` (`./frames.ts`): the
      // extension's too. Vitest reads it from here, for the project and for the root.
      const { test } = config;
      const onStackTrace = frameFilterOf({
        onStackTrace: test.onStackTrace,
        backtrace: configuration.backtrace,
        ownFolders: extension ? [extension.folder] : [],
      });
      test.onStackTrace = onStackTrace;
      projects.set(
        config,
        createPluginProject({
          root: config.root,
          mode,
          options,
          extension,
          onStackTrace,
        }),
      );
    },
    configureVitest: (setup) =>
      projects.get(setup.project.vite.config)?.configureVitest(setup),
    transform(content, file) {
      // A feature file's own module, its id the file: an import with a query (its text, `?raw`;
      // its URL, `?url`) is another module, Vite's.
      return isFeatureFile(file)
        ? projects
            .get(this.environment.getTopLevelConfig())
            ?.featureModule(content, file)
        : undefined;
    },
  };
  if (!extension) {
    return [plugin];
  }
  /** The extension's part of a feature file's module, after every other plugin's. */
  const transformed: Plugin = {
    name: transformedPlugin,
    // After a normal plugin's transform, before Vite's import analysis.
    enforce: "post",
    transform(code, file) {
      return isFeatureFile(file)
        ? projects
            .get(this.environment.getTopLevelConfig())
            ?.transformedModule(code, file)
        : undefined;
    },
  };
  return [plugin, transformed];
};
