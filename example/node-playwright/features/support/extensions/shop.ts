// What the cart's and the payment's steps share: the run's browser, and each scenario's page in it
// (Playwright's), on the shop served for the run (`app/serve.ts`).
import { createExtension } from "@lotun/vitest-cucumber";
import { chromium } from "@playwright/test";
import { inject } from "vitest";

export const shop = createExtension((eb) =>
  eb
    .context(async () => ({
      browser: await chromium.launch({ headless: true }),
      appUrl: inject("appUrl"),
    }))
    .world(async ({ context: { browser, appUrl } }) => {
      const context = await browser.newContext({ baseURL: appUrl });
      return { context, page: await context.newPage() };
    })
    .define(({ After, AfterAll }) => {
      // Each scenario's own page, closed with its context.
      After(async ({ world }) => {
        await world.context.close();
      });

      // The run's browser, closed once the worker's scenarios are done.
      AfterAll(async ({ context: { browser } }) => {
        await browser.close();
      });
    }),
);
