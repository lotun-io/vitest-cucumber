// Browser mode (a project with `test.browser.enabled`): the plugin's (`./plugin/createPlugin.ts`),
// its feature files' tests run in the page (`../worker/browser/feature.ts`). On top of it: the
// browser packages pre-bundled as Vite starts (`./browser/browserPackages.ts`), the support files
// named to Vite's scanner (the `import` globs, from Vite's root, the project's: what they import
// pre-bundled too; a folder in `import` isn't scanned, Vite globbing files only), the plugin's
// folder served (`./browser/servedOwnFiles.ts`), the command the page locates its support code's
// calls with (`./browser/locate.ts`). No compatibility: `cucumberCompatibility()` refuses a browser
// project (cucumber's own code needs Node.js: `./plugin/compatibility.ts`).
import {
  browserDependencies,
  browserExcluded,
} from "./browser/browserPackages.ts";
import { vitestCucumberLocate } from "./browser/locate.ts";
import { serveOwnFiles } from "./browser/servedOwnFiles.ts";
import type { PluginMode } from "./plugin/createPlugin.ts";
import { ownModule } from "./utils/ownModule.ts";

export const browserMode: PluginMode = {
  runtime: ownModule("worker/browser/feature"),
  setupFile: ownModule("worker/browser/setupFile"),
  config: (configuration) => ({
    test: {
      browser: { commands: { vitestCucumberLocate } },
      // Vitest's file system module cache off for the project: a feature's module is made from
      // more than its file's text (the support files' list, the options), so the plugin opts its
      // feature modules out of it (`defineCacheKeyGenerator`), which Vitest 5.1.2 doesn't apply to
      // a browser instance (`notes/issues.md` 33). To drop once it does.
      fsModuleCache: false,
    },
    optimizeDeps: {
      include: browserDependencies,
      exclude: browserExcluded,
      entries: configuration.import,
    },
  }),
  configResolved: serveOwnFiles,
};
