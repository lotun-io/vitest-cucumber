import { After, AfterAll, Status } from "@lotun/vitest-cucumber";

// A failed scenario's page as a screenshot on its test (a Vitest annotation), then its context closed.
After(async (world, { result }) => {
  if (result?.status === Status.FAILED) {
    await world.annotate("the page as it failed", "screenshot", {
      contentType: "image/png",
      body: await world.page.screenshot(),
    });
  }
  await world.context.close();
});

// The run's browser (`world.ts`' context), closed once the worker's scenarios are done.
AfterAll(async ({ browser }) => {
  await browser.close();
});
