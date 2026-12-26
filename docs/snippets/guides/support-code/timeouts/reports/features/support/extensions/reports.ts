import { createExtension } from "@lotun/vitest-cucumber";
import { makeReport } from "../../../src/reports.ts";

export const reports = createExtension((eb) =>
  eb.define(({ Before, When }) => {
    // Shares the scenario's time with its other steps
    When("the monthly report is made", async ({ signal }) => {
      await makeReport("monthly", { signal });
    });

    // A minute of its own
    When(
      "the yearly report is made",
      { timeout: 60_000 },
      async ({ signal }) => {
        await makeReport("yearly", { signal });
      },
    );

    // The `timeout` of Vitest's tag `@slow`
    Before({ tags: "@archive", timeout: "@slow" }, async ({ signal }) => {
      await makeReport("archive", { signal });
    });
  }),
);
