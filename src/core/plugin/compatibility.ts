// `cucumberCompatibility(library)`: a project's support code written for another library too, run as
// that library's (today `@cucumber/cucumber`'s own `Given`, hooks, …), node mode only: a plugin of its
// own next to `cucumber()` in the project's plugins (the user's call 2026-12-11, replacing
// 2026-12-10's `defineSupport({ compatibility })` read from the support files). Cucumber's
// definition methods, `world` and `context` made the plugin's (`../../worker/node/cucumberMethods.ts`)
// both ways in (the user's call 2026-12-11, `tmp/compat-assign/`): an alias for what Vite
// transforms, `@cucumber/cucumber` alone (a regular expression: a string `find` also takes its
// subpaths, `@cucumber/cucumber/api` stays cucumber's own) to a module of the plugin's, cucumber's
// CommonJS exports re-exported but those (its `lib/index.js`, not its ES module entry `wrapper.mjs`,
// which copies cucumber's methods as it loads: a package Node loads imports it once the setup file
// has changed them); and a setup file of its own, first in the project's `setupFiles`
// (`../../worker/node/compatibilitySetup.ts`), which writes them on cucumber's exports object, for
// `require` and a package Node loads, and sets cucumber's workers' environment variables. The plugin's errors: a library it doesn't run, as it's made;
// a browser project (Storybook's story tests among them: cucumber's own code needs Node.js), or one
// without `cucumber()`, as Vitest sets the project up. Main only.
import { createRequire } from "node:module";
import type { Plugin } from "vitest/config";
import {
  cucumberMethods,
  cucumberScopes,
} from "../../utils/cucumberMethods.ts";
import { pluginError } from "../../utils/errors.ts";
import { ownModule } from "../utils/ownModule.ts";
import { stringify } from "../utils/stringify.ts";
import { isInstance } from "./instances.ts";

/** The libraries whose support code the plugin runs. */
export type CompatibleLibrary = "@cucumber/cucumber";

const compatibleLibraries: readonly string[] = [
  "@cucumber/cucumber",
] satisfies CompatibleLibrary[];

/** The module `@cucumber/cucumber` resolves to in the project's code. */
const cucumberModule = "\0vitest-cucumber:cucumber";

/**
 * The module's code: cucumber's CommonJS exports (its entry as the worker's `require` finds it, from
 * the plugin's folder: cucumber is its peer), but the plugin's methods, `world` and `context`.
 */
const cucumberModuleCode = () =>
  [
    `export * from ${stringify(createRequire(import.meta.url).resolve("@cucumber/cucumber"))};`,
    `export { ${[...cucumberMethods, ...cucumberScopes].join(", ")} } from ${stringify(ownModule("worker/node/cucumberMethods"))};`,
    "",
  ].join("\n");

/**
 * The plugin running `library`'s support code too, in node mode (as a config gives it, whatever its
 * type says: a library the plugin doesn't run throws here).
 */
export const cucumberCompatibility = (library: CompatibleLibrary): Plugin => {
  if (typeof library !== "string" || !compatibleLibraries.includes(library)) {
    throw pluginError(
      `cucumberCompatibility() can't run ${JSON.stringify(library)}, only "@cucumber/cucumber"`,
      { stack: "" },
    );
  }
  return {
    name: "vitest-cucumber:compatibility",
    config: () => ({
      resolve: {
        alias: [{ find: /^@cucumber\/cucumber$/, replacement: cucumberModule }],
      },
    }),
    resolveId: (source) =>
      source === cucumberModule ? cucumberModule : undefined,
    load: (id) => (id === cucumberModule ? cucumberModuleCode() : undefined),
    configureVitest: ({ project }) => {
      if (project.config.browser.enabled) {
        throw pluginError(
          `cucumberCompatibility() runs in node mode only: ${library}'s own code needs Node.js, and this project runs its tests in a browser`,
          { stack: "" },
        );
      }
      if (!project.vite.config.plugins.some(isInstance)) {
        throw pluginError(
          `cucumberCompatibility() needs cucumber() in the same project's plugins`,
          { stack: "" },
        );
      }
      project.config.setupFiles.unshift(
        ownModule("worker/node/compatibilitySetup"),
      );
    },
  };
};
