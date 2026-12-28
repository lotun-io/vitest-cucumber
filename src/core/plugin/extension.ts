// A plugin built on this one (`@lotun/storybook-cucumber`'s, for Storybook's story tests): the plugin
// as it is, its mode the project's, but each feature file's test module the extension's own
// (`ExtensionHooks["featureModule"]`), and what it reads beyond a feature file's text its own too:
// the files whose change makes a feature's module out of date (`onFileChange`), the tags its tests
// may have (`declaredTagsOf`). Its package is the plugin's to serve: its folder in `server.fs.allow`
// and its frames internal, its name never pre-bundled (one copy of its browser modules and the
// plugin's). `@lotun/vitest-cucumber/internal/core`'s, for that plugin alone. Main only.
import type { TestProject, Vitest } from "vitest/node";
import type { Feature } from "../../types/feature.ts";
import type { CheckedPlan } from "../feature/checkedPlan.ts";
import type { FeaturePlans, FileChange } from "../feature/plans.ts";

/** What the plugin gives its extension, for a project. */
export interface PluginCore {
  /** The project's root. */
  root: () => string;
  /**
   * What the plugin knows of the feature files (`../feature/plans.ts`): its cache the extension's
   * too, the user's options (`configuration`).
   */
  plans: FeaturePlans;
}

/** A feature file as its test module is made from it: parsed, its tags read. */
export interface FeatureModuleSource {
  /** The feature file's path. */
  file: string;
  /** The feature file, from the root, with `/`. */
  uri: string;
  content: string;
  plan: CheckedPlan;
  /** What the plugin's own module gives its feature runtime: the root, its Gherkin, the run's options. */
  feature: Feature;
  /** The support files, absolute, in order. */
  supportFiles: readonly string[];
}

/** What the extension does in a project, made once the plugin's core is (`PluginExtension["setUp"]`). */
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
  /**
   * A feature file's module once every other plugin transformed it: what it's served as, if not
   * `code`. One that can't be made throws, as `featureModule` does.
   */
  transformedModule?: (
    code: string,
    file: string,
  ) => { code: string; map?: { mappings: string } | null } | undefined;
  /** As Vitest sets a project up, after the plugin's own (a browser instance is a project). */
  configureVitest?: (setup: { vitest: Vitest; project: TestProject }) => void;
}

/** A plugin built on this one. */
export interface PluginExtension {
  /** Its package's name: never pre-bundled for a page. */
  packageName: string;
  /** Its package's folder: served to a page, its frames internal. */
  folder: string;
  /** Its hooks for a project, given the plugin's core there: called once per project. */
  setUp: (core: PluginCore) => ExtensionHooks;
}
