import { defineSupport } from "@lotun/vitest-cucumber";
import { reports } from "./extensions/reports.ts";

defineSupport((sb) =>
  sb.extend({ reports }).timeouts({
    // Each step, on its own
    step: 5_000,
    // Each Before, After, BeforeStep and AfterStep hook, World maker and transformer
    hook: 10_000,
    // Each BeforeAll and AfterAll hook and context maker
    globalHook: 60_000,
  }),
);
