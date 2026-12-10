import { AfterAll, defineSupport } from "@lotun/vitest-cucumber";
import { chromium } from "@playwright/test";

export const support = defineSupport({
  // The run's context: one browser for the worker's scenarios.
  context: async () => ({ browser: await chromium.launch({ headless: true }) }),
  // Each scenario's World: a browser context and page of its own, in that browser.
  world: async ({ browser }) => {
    const context = await browser.newContext();
    return { context, page: await context.newPage() };
  },
});

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}

AfterAll(async ({ browser }) => {
  await browser.close();
});
