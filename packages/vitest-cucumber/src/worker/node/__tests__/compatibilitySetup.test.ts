// Cucumber's parallel workers' environment variables, which `cucumberCompatibility()`'s setup file
// sets (`../compatibilitySetup.ts`) as cucumber sets them for each worker: the module evaluated in
// the test (by another id), after `withProvided` has set the provided `maxWorkers`. (Without main's
// alias it writes cucumber's own methods back on its exports: a test file's own worker.)
import { afterEach, expect, test, vi } from "vitest";
import { withProvided } from "../../../__tests__/withProvided.ts";

// The variables the module sets, stubbed first: put back as they were after each test.
afterEach(() => {
  vi.unstubAllEnvs();
});

withProvided({ maxWorkers: 3 });

test("parallel, the worker's slot from 0, Vitest's maxWorkers", async () => {
  for (const name of [
    "CUCUMBER_PARALLEL",
    "CUCUMBER_WORKER_ID",
    "CUCUMBER_TOTAL_WORKERS",
  ]) {
    vi.stubEnv(name, undefined);
  }
  // @ts-expect-error: the module again, by another id
  await import("../compatibilitySetup.ts?env");
  expect(process.env.CUCUMBER_PARALLEL).toBe("true");
  expect(process.env.CUCUMBER_WORKER_ID).toBe(
    String(Number(process.env.VITEST_POOL_ID) - 1),
  );
  expect(process.env.CUCUMBER_TOTAL_WORKERS).toBe("3");
});
