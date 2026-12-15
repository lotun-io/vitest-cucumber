// The plugin's overrides of the runtime's conventions (`createRuntime`'s `conventionOverrides`,
// made by `./loadRuntime.ts` in every host with its warning): cucumber's settings calls the plugin
// doesn't take, `setDefaultTimeout`, `setWorldConstructor` and `setParallelCanAssign`, each checked
// as cucumber's convention checks it (`parse`: a wrong call is still the runtime's error), then
// ignored (nothing set: the run keeps the plugin's convention's settings and `defineSupport`'s
// World) and warned about in the plugin's words, saying what the plugin has in its place (timeouts
// are Vitest's, the World `defineSupport`'s, the workers Vitest's): code written for cucumber runs
// beside the plugin's unchanged. Cucumber's three methods are recorded with
// `cucumberCompatibility()` alone (the plugin's API has none of them). A BeforeAll or AfterAll hook
// `on` cucumber's coordinator needs none: the plugin's convention's settings have no coordinator,
// its refusal the runtime's. Anywhere.
import type { ConventionOverridesByName } from "@lotun/cucumber-runtime";

/** The plugin's overrides of the runtime's conventions, by name, warning by `warn`. */
export const conventionOverridesOf = (
  warn: (message: string) => void,
): ConventionOverridesByName => {
  /** A reader checking its call, then ignoring it: `<method> is ignored, <instead>`. */
  const ignored =
    (instead: string) =>
    (method: string, _args: unknown[], parse: () => unknown) => {
      parse();
      warn(`${method} is ignored, ${instead}`);
      return {};
    };
  return {
    "@cucumber/cucumber": {
      parseArguments: {
        defaultTimeouts: ignored(
          "set Vitest's testTimeout and hookTimeout instead",
        ),
        makeWorld: ignored(
          "make the World with defineSupport's world function instead",
        ),
        parallelCanAssign: ignored(
          "Vitest decides which worker runs each feature file",
        ),
      },
    },
  };
};
