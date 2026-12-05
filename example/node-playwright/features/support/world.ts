import { AfterAll, BeforeAll, defineSupport } from "@lotun/vitest-cucumber";
import { type Browser, chromium } from "@playwright/test";

let browser: Browser;

/** Each scenario's World: a context and page of its own, in the browser the worker's scenarios share. */
export const support = defineSupport({
  world: async () => {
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

// One browser for the worker's scenarios.
BeforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});

AfterAll(async () => {
  await browser.close();
});
