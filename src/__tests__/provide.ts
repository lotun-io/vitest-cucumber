// The unit project's global setup: what the plugin provides its workers (no plugin runs in the unit
// project), for the modules that read it (`inject("vitestCucumber")`). As a node-mode run would have
// it (Vitest's defaults); a test that needs another value sets it for its own file
// (`./withProvided.ts`).
import type { TestProject } from "vitest/node";
import type {} from "../types/providedContext.ts";

export default ({ provide }: TestProject) => {
  provide("vitestCucumber", {
    isolate: true,
    colors: false,
    maxWorkers: 1,
    hookTimeout: 10_000,
  });
};
