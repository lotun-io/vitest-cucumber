// `cucumberCompatibility("@cucumber/cucumber")`'s setup file (node mode; first in the project's
// `setupFiles`: `../../core/plugin/compatibility.ts`): cucumber's CommonJS exports object made the
// plugin's, before anything of the project's loads cucumber, for what main's alias never sees: a
// `require` (cucumber's `lib/index.js`) and a package Node loads (its `import` cucumber's
// `wrapper.mjs`, which copies that object's exports as it loads: `export const Given =
// cucumber.Given`). The plugin's methods, `world` and `context` (`./cucumberMethods.ts`) taken
// through the alias (`vi.importActual`: the alias module, cucumber's own exports but those), written
// on the object: the methods assigned, `world` and `context` defined (cucumber's are getters). With
// `isolate: false` Vitest runs it again before each test file, its imports cached: the same values
// written again. And first cucumber's parallel workers' environment variables, as cucumber 13.3.0
// sets them for each worker (`lib/runtime/parallel/adapter.ts`), for support code written for
// cucumber that reads them (the user's call 2026-12-05): `CUCUMBER_PARALLEL` "true",
// `CUCUMBER_WORKER_ID` the worker's slot from "0" (cucumber's ids run 0 to N-1: Vitest's
// `VITEST_POOL_ID`, 1 to `maxWorkers`, less one), `CUCUMBER_TOTAL_WORKERS` Vitest's `maxWorkers`.
// Node mode only.
import { createRequire } from "node:module";
import { inject, vi } from "vitest";
import {
  cucumberMethods,
  cucumberScopes,
} from "../../utils/cucumberMethods.ts";

process.env.CUCUMBER_PARALLEL = "true";
process.env.CUCUMBER_WORKER_ID = String(
  Number(process.env.VITEST_POOL_ID ?? "1") - 1,
);
process.env.CUCUMBER_TOTAL_WORKERS = String(
  inject("vitestCucumber").maxWorkers,
);

const cucumber = createRequire(import.meta.url)("@cucumber/cucumber") as Record<
  string,
  unknown
>;
const ours =
  await vi.importActual<Record<string, unknown>>("@cucumber/cucumber");
Object.assign(
  cucumber,
  Object.fromEntries(cucumberMethods.map((method) => [method, ours[method]])),
);
for (const scope of cucumberScopes) {
  Object.defineProperty(cucumber, scope, {
    value: ours[scope],
    enumerable: true,
    configurable: true,
  });
}
