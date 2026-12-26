// What Guides › Support code › Timeouts says of `.timeouts()` (`../support.ts`), its extension: not
// quoted.
import { createExtension } from "@lotun/vitest-cucumber";

export const reports = createExtension((eb) =>
  eb.define(({ When }) => {
    When("the report is made", () => {});
  }),
);
