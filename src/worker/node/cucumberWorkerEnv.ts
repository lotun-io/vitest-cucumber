// Cucumber's parallel workers' environment variables, as cucumber 13.3.0 sets them for each worker
// (`lib/runtime/parallel/adapter.ts`), for support code written for cucumber that reads them (node
// mode, `compatibility` naming cucumber; the user's call 2026-12-05): `CUCUMBER_PARALLEL` "true",
// `CUCUMBER_WORKER_ID` the worker's slot from "0" (cucumber's ids run 0 to N-1: Vitest's
// `VITEST_POOL_ID`, 1 to `maxWorkers`, less one), `CUCUMBER_TOTAL_WORKERS` Vitest's `maxWorkers`.
// Set by the plugin's setup file before any support code loads (`./setupFile.ts`); a module, so once
// per worker. Node mode only.
import { inject } from "vitest";

process.env.CUCUMBER_PARALLEL = "true";
process.env.CUCUMBER_WORKER_ID = String(
  Number(process.env.VITEST_POOL_ID ?? "1") - 1,
);
process.env.CUCUMBER_TOTAL_WORKERS = String(
  inject("vitestCucumber").maxWorkers,
);
