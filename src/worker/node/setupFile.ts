// The plugin's setup file, first in the project's `setupFiles` (`../../core/nodePlugin.ts`). With
// `isolate: false` Vitest runs it again before each test file, its imports cached: what it does,
// it does in the modules it imports, once per worker. The real timers saved before the project's
// own setup files run (`../platform/realTimers.ts`); with `compatibility` naming cucumber, cucumber's `world`
// and `context` made the plugin's (`./cucumberScope.ts`), and its parallel workers' environment
// variables set (`./cucumberWorkerEnv.ts`), imported only then.
import { inject } from "vitest";
import "../platform/realTimers.ts";

if (inject("vitestCucumber").compatibility.includes("@cucumber/cucumber")) {
  await import("./cucumberScope.ts"); // cucumber's getters redefined, its `import` entry checked
  await import("./cucumberWorkerEnv.ts");
}
