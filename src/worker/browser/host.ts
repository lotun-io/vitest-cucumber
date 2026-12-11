// Browser mode's host (`../platform/host.ts`): the runtime's settings (the page has no
// `AsyncLocalStorage`: the World and the context are plain variables, the runtime's default; an
// uncaught error is the window's `error`, the runtime's default too; the real timers, saved before
// the project's setup files: `../vitest/realTimers.ts`; no timeout of a definition's own, so
// Vitest's bound its scenario and BeforeAll and AfterAll); the support code imported as it is
// (no compatibility: `cucumberCompatibility()` refuses a browser project, cucumber's own code needs
// Node.js; a support file importing cucumber fails as it loads); a call's place asked of main (`./locate.ts`), which has the source maps. Browser-safe.
import type { Host } from "../platform/host.ts";
import { realTimers } from "../vitest/realTimers.ts";
import { locateInMain } from "./locate.ts";

export const browserHost: Host = {
  environment: { timers: realTimers, defaultTimeouts: { test: -1, hook: -1 } },
  loadSupport: async (_feature, importSupport) => {
    await importSupport();
  },
  locate: () => locateInMain,
};
