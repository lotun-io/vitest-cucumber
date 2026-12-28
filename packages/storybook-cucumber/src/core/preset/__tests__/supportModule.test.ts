import { expect, test } from "vitest";
import { supportModuleCode } from "../supportModule.ts";

test("the support module's code: the support files imported in order (no path but in an `import()`, which a build replaces), the run, the Vitest settings, and the page reloaded on its own hot update", () => {
  const code = supportModuleCode({
    supportFiles: [
      "/project/features/support/api.ts",
      "/project/features/steps.ts",
    ],
    run: {
      cwd: "/project",
      options: { dryRun: false, strict: true, worldParameters: {} },
    },
    vitest: {
      testTimeout: Infinity,
      hookTimeout: 30_000,
      tags: [{ name: "@slow", timeout: 60_000 }],
    },
  });
  expect(code.split("\n")).toEqual([
    'export const support = { importSupport: async () => { await import("/project/features/support/api.ts"); await import("/project/features/steps.ts"); }, run: {"cwd":"/project","options":{"dryRun":false,"strict":true,"worldParameters":{}}}, vitest: {"testTimeout":null,"hookTimeout":30000,"tags":[{"name":"@slow","timeout":60000}]} };',
    "if (import.meta.hot) import.meta.hot.accept(() => location.reload());",
    "",
  ]);
});
