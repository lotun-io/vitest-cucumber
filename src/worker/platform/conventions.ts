// The plugin's conventions and settings (`createRuntime`'s `conventions` and `settings`, made by
// `./loadRuntime.ts` in every host with its warning): the runtime's two presets' conventions, of
// cucumber's the settings calls the plugin doesn't take, `setDefaultTimeout`, `setWorldConstructor`
// and `setParallelCanAssign`, each checked by cucumber's own reader (a wrong call is still the
// runtime's error), then ignored (nothing set: the run keeps the plugin's settings and
// `defineSupport()`'s World) and warned about in the plugin's words, saying what the plugin has in
// its place (timeouts are Vitest's and `defineSupport`'s `.timeouts()`'s, the World `defineSupport`'s `.world()`'s, the workers
// Vitest's): code written for cucumber runs beside the plugin's unchanged. Cucumber's three methods
// are recorded with `cucumberCompatibility()` alone (the plugin's API has none of them). The
// settings the plugin's preset's: no World or context but `defineSupport()`'s, no limit
// (each run's is its host's: `../vitest/limits.ts`), no coordinator (a BeforeAll or AfterAll hook `on` cucumber's coordinator refused, the
// runtime's words). And a host's own change of the conventions (`Host["conventions"]`: node mode's,
// cucumber's steps' data tables). Anywhere.
import {
  type ConventionRules,
  createPreset,
  type PresetName,
  type Settings,
} from "@lotun/cucumber-runtime";

/** The plugin's conventions, by name: both presets'. */
export type PluginConventions = Record<PresetName, ConventionRules>;

/** A settings call's reader, as a convention's `parseArguments` has each. */
type Reader = (method: string, args: unknown[]) => unknown;

/** The plugin's conventions, warning by `warn`. */
export const pluginConventions = (
  warn: (message: string) => void,
): PluginConventions => {
  const cucumber = createPreset("@cucumber/cucumber").convention;
  const readers = cucumber.parseArguments;
  /** A reader checking its call by cucumber's `read`, then ignoring it, warned. */
  const ignored =
    (read: Reader, instead: string) => (method: string, args: unknown[]) => {
      read(method, args);
      warn(`${method} is ignored, ${instead}`);
      return {};
    };
  return {
    "@lotun/vitest-cucumber": createPreset("@lotun/vitest-cucumber").convention,
    "@cucumber/cucumber": {
      ...cucumber,
      parseArguments: {
        ...readers,
        timeouts: ignored(
          readers.timeouts,
          "set defineSupport's .timeouts(), or Vitest's testTimeout and hookTimeout, instead",
        ),
        makeWorld: ignored(
          readers.makeWorld,
          "make the World with defineSupport's .world() instead",
        ),
        parallelCanAssign: ignored(
          readers.parallelCanAssign,
          "Vitest decides which worker runs each feature file",
        ),
      },
    },
  };
};

/**
 * What the plugin's runtime is made with (`createRuntime`'s `conventions` and `settings`): its
 * conventions, warning by `warn`, as a host's `change` makes them (`Host["conventions"]`), and the
 * plugin's preset's settings.
 */
export const pluginRuntimeOptions = (
  warn: (message: string) => void,
  change: (conventions: PluginConventions) => PluginConventions = (
    conventions,
  ) => conventions,
): { conventions: PluginConventions; settings: Settings } => ({
  conventions: change(pluginConventions(warn)),
  settings: createPreset("@lotun/vitest-cucumber").settings,
});
