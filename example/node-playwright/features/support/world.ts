import { defineSupport } from "@lotun/vitest-cucumber";
import { chromium } from "@playwright/test";
import { inject, type TestContext, TestRunner } from "vitest";

export const support = defineSupport()
  // The run's context: one browser for the worker's scenarios, and the shop's address
  // (`app/serve.ts`).
  .context(async () => ({
    browser: await chromium.launch({ headless: true }),
    appUrl: inject("appUrl"),
  }))
  // Each scenario's World: a browser context and page of its own, in that browser, and Vitest's
  // `annotate` for its test.
  .world(async ({ browser, appUrl }) => {
    // A World is made in its scenario's test: there always is one.
    const test = TestRunner.getCurrentTest()!;
    const context = await browser.newContext({ baseURL: appUrl });
    return {
      context,
      page: await context.newPage(),
      /** An annotation on the scenario's test: Vitest's `annotate`. */
      get annotate(): TestContext["annotate"] {
        return test.context.annotate;
      },
    };
  });

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
