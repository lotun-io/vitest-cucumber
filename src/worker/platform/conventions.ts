// The plugin's overrides of the runtime's conventions (`createRuntime`'s `conventions`, given by
// `./loadRuntime.ts` in every host): cucumber's settings calls the plugin doesn't take,
// `setDefaultTimeout`, `setWorldConstructor` and `setParallelCanAssign`, refused by their readers,
// each in the plugin's words, saying what the plugin has in its place (timeouts are Vitest's, the
// World `defineSupport`'s, the workers Vitest's). A reader throws the runtime's user error, which
// the runtime gives the call's frames and the plugin shows as its own (`../errors/shownError.ts`).
// Cucumber's three methods are recorded with `cucumberCompatibility()` alone (the plugin's API has
// none of them). A BeforeAll or AfterAll hook `on` cucumber's coordinator needs none: the plugin's
// convention's settings have no coordinator, its refusal the runtime's. Anywhere.
import { type Conventions, runtimeUserError } from "@lotun/cucumber-runtime";

/** A reader refusing its call: `<method> isn't supported, <instead>`. */
const refused =
  (instead: string) =>
  (method: string): never => {
    throw runtimeUserError(`${method} isn't supported, ${instead}`);
  };

/** The plugin's overrides of the runtime's conventions, by name. */
export const conventions: Conventions = {
  "@cucumber/cucumber": {
    parseArguments: {
      defaultTimeouts: refused(
        "set Vitest's testTimeout and hookTimeout instead",
      ),
      makeWorld: refused(
        "make the World with defineSupport's world function instead",
      ),
      parallelCanAssign: refused(
        "Vitest decides which worker runs each feature file",
      ),
    },
  },
};
