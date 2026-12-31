// Browser mode (a project with `test.browser.enabled`): the plugin's (`./plugin/createPlugin.ts`),
// its feature files' tests run in the page (`../worker/browser/feature.ts`). On top of it: the
// page's packages (`./browser/pagePackages.ts`, an extension's too), the browser packages
// pre-bundled as Vite starts, the plugin and the extension never, the plugin always the project's
// copy; the support files named to Vite's scanner (the `import` globs, a folder too, from Vite's
// root, the project's: what they import pre-bundled too, as Vite makes its cache); the plugin's and the extension's folders served
// (`./browser/servedOwnFiles.ts`); the command the page locates its support code's calls with
// (`./browser/locate.ts`); in Safari, the errors' frames outside the project's folder mapped
// (`./browser/servedFrames.ts`). No compatibility: `cucumberCompatibility()`
// refuses a browser project (cucumber's own code needs Node.js: `./plugin/compatibility.ts`).
// Main only.
import { vitestCucumberLocate } from "./browser/locate.ts";
import { pagePackages } from "./browser/pagePackages.ts";
import { servedFramesReporter } from "./browser/servedFrames.ts";
import { serveFolders } from "./browser/servedOwnFiles.ts";
import type { PluginMode } from "./plugin/createPlugin.ts";
import { ownModule } from "./utils/ownModule.ts";

export const browserMode: PluginMode = {
  runtime: ownModule("worker/browser/feature"),
  setupFile: ownModule("worker/browser/setupFile"),
  config: (configuration, extension) => {
    const { include, exclude, dedupe } = pagePackages(extension);
    return {
      test: {
        browser: { commands: { vitestCucumberLocate } },
        // Vitest's file system module cache off for the project: a feature's module is made from
        // more than its file's text (the support files' list, the options), so the plugin opts its
        // feature modules out of it (`defineCacheKeyGenerator`), which Vitest 5.1.2 doesn't apply to
        // a browser instance (`docs/content/developers/issues.mdx` 33). To drop once it
        // does.
        fsModuleCache: false,
      },
      resolve: { dedupe },
      optimizeDeps: {
        include,
        exclude,
        entries: configuration.import,
      },
    };
  },
  configResolved: (config, extension) => {
    serveFolders(config, pagePackages(extension).folders);
  },
  reporter: servedFramesReporter,
};
