// What the cart's and the payment's steps share: the run's browser, and each scenario's page in it
// (Playwright's), on the shop served for the run (`app/serve.ts`).
import { createExtension, Status } from "@lotun/vitest-cucumber";
import { chromium } from "@playwright/test";
import { inject, TestRunner } from "vitest";

export const shop = createExtension((eb) =>
  eb
    .context(async () => ({
      browser: await chromium.launch({ headless: true }),
      appUrl: inject("appUrl"),
    }))
    .world(async ({ context: { browser, appUrl } }) => {
      // A World is made in its scenario's test: there always is one.
      const test = TestRunner.getCurrentTest()!;
      const context = await browser.newContext({ baseURL: appUrl });
      return {
        context,
        page: await context.newPage(),
        /** An annotation on the scenario's test: Vitest's `annotate`. */
        annotate: test.context.annotate,
      };
    })
    .define(({ After, AfterAll }) => {
      // A failed scenario's page as a screenshot on its test (a Vitest annotation), then its
      // context closed.
      After(async ({ world, result }) => {
        if (result?.status === Status.FAILED) {
          await world.annotate("the page as it failed", "screenshot", {
            contentType: "image/png",
            body: await world.page.screenshot(),
          });
        }
        await world.context.close();
      });

      // The run's browser, closed once the worker's scenarios are done.
      AfterAll(async ({ context: { browser } }) => {
        await browser.close();
      });
    }),
);
