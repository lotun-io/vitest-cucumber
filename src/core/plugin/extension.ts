// A plugin built on this one (`@lotun/storybook-cucumber`'s, for Storybook's story tests): the plugin
// as it is, its mode the project's, but each feature file's test module the extension's own
// (`ExtensionHooks["featureModule"]`), and what it reads beyond a feature file's text its own too:
// the files whose change makes a feature's module out of date (`onFileChange`), the tags its tests
// may have (`declaredTagsOf`). Its package is the plugin's to serve: its folder in `server.fs.allow`
// and its frames internal, its name never pre-bundled (one copy of its browser modules and the
// plugin's). `@lotun/vitest-cucumber/internal/core`'s, for that plugin alone. Main only.
import type { Plugin } from "vitest/config";
import type { Feature, FeatureGherkin } from "../../types/feature.ts";
import type { Configuration } from "../../types/options.ts";
import type { Plan } from "../feature/plan.ts";
import type { FeaturePlans, FileChange } from "../feature/plans.ts";

/** What the plugin gives its extension, as it's made. */
export interface PluginCore {
  /** The project's root (Vite's, once resolved). */
  root: () => string;
  /** The user's options, cucumber's defaults for the rest. */
  configuration: Configuration;
  /** What the plugin knows of the feature files (`../feature/plans.ts`): its cache the extension's too. */
  plans: FeaturePlans;
}

/** A feature file as its test module is made from it: parsed, its tags read. */
export interface FeatureModuleSource {
  /** The feature file's path. */
  file: string;
  /** The feature file, from the root, with `/`. */
  uri: string;
  content: string;
  plan: Plan & { gherkin: FeatureGherkin };
  /** What the plugin's own module gives its feature runtime: the root, its Gherkin, the run's options. */
  feature: Feature;
  /** The support files, absolute, in order. */
  supportFiles: readonly string[];
}

/** What the extension does, made once the plugin's core is (`PluginExtension["setUp"]`). */
export interface ExtensionHooks {
  /**
   * A feature file's test module, in place of the plugin's: its code and map, and the tags its tests
   * have beyond its Gherkin tags (declared on the project). One that can't be made throws (the
   * plugin's error: its module then fails with it).
   */
  featureModule: (source: FeatureModuleSource) => Promise<{
    code: string;
    map?: { mappings: string } | null;
    tags?: readonly string[];
  }>;
  /** A failing module's code (`code`, the plugin's), as the extension serves it. */
  failingModule?: (code: string) => string;
  /**
   * A watching Vitest's file event (the plugin's plans told first: `supportFilesChanged`, whether the
   * support files' list is another): the feature files whose modules it made out of date.
   */
  onFileChange?: (
    type: FileChange,
    file: string,
    supportFilesChanged: boolean,
  ) => Promise<readonly string[]>;
  /** Every tag feature file `file`'s tests may have (`tags`, its Gherkin tags, among them). */
  declaredTagsOf?: (
    file: string,
    tags: readonly string[],
  ) => Promise<readonly string[]>;
  /** The extension's own Vite plugins, after the plugin's. */
  plugins?: Plugin[];
}

/** A plugin built on this one. */
export interface PluginExtension {
  /** Its package's name: never pre-bundled for a page. */
  packageName: string;
  /** Its package's folder: served to a page, its frames internal. */
  folder: string;
  /** Its hooks, given the plugin's core. */
  setUp: (core: PluginCore) => ExtensionHooks;
}
