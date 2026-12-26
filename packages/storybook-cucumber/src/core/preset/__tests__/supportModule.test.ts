import { expect, test } from "vitest";
import { supportModuleCode } from "../supportModule.ts";

test("the support module's code: the support files imported in order, the run, and the page reloaded on its own hot update", () => {
  const code = supportModuleCode({
    supportFiles: [
      "/project/features/support/api.ts",
      "/project/features/steps.ts",
    ],
    run: {
      cwd: "/project",
      options: { dryRun: false, strict: true, worldParameters: {} },
    },
  });
  expect(code.split("\n")).toEqual([
    'export const support = { importSupport: async (loading) => { loading?.("/project/features/support/api.ts"); await import("/project/features/support/api.ts"); loading?.("/project/features/steps.ts"); await import("/project/features/steps.ts"); }, run: {"cwd":"/project","options":{"dryRun":false,"strict":true,"worldParameters":{}}} };',
    "if (import.meta.hot) import.meta.hot.accept(() => location.reload());",
    "",
  ]);
});
