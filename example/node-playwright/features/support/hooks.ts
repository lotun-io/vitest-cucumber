import { After, Status } from "@lotun/vitest-cucumber";
import { TestRunner } from "vitest";

// A failed scenario's page as a screenshot on its test (a Vitest annotation), then its context closed.
After(async (world, { result }) => {
  if (result?.status === Status.FAILED) {
    await TestRunner.getCurrentTest()?.context.annotate("the page as it failed", "screenshot", {
      contentType: "image/png",
      body: await world.page.screenshot(),
    });
  }
  await world.context.close();
});
