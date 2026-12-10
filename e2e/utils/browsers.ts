// The e2e run's browsers (the e2e project's `globalSetup`): a browser server per Playwright engine,
// Chromium, Firefox and WebKit, for the whole run, which every nested Vitest in browser mode
// connects to (`../features/support/harness.ts`'s `browserOptions`), each opening its own context
// and pages: no browser launched per Vitest. Idle, all three hold ~400 MB (PSS, measured
// 2026-12-04: Chromium 119, Firefox 243, WebKit 57). Their endpoints provided to the workers
// (`browserEndpoints`); closed as the run ends. Firefox keeps its permissions and certificates in
// memory, not in its profile's files: a context's profile written to disk under load timed out a
// connection on Windows ("Failed to connect to the browser session", vitest-dev/vitest#11800's
// thread, 2026-11-24).
import { chromium, firefox, webkit } from "playwright";
import type { TestProject } from "vitest/node";
import type { Engine } from "./cases.ts";

declare module "vitest" {
  interface ProvidedContext {
    /** The run's browser servers' WebSocket endpoints, by engine. */
    browserEndpoints: Record<Engine, string>;
  }
}

export default async ({ provide }: TestProject) => {
  const servers = await Promise.all([
    chromium.launchServer({ headless: true }),
    firefox.launchServer({
      headless: true,
      firefoxUserPrefs: {
        "permissions.memory_only": true,
        "security.nocertdb": true,
      },
    }),
    webkit.launchServer({ headless: true }),
  ]);
  const [chromiumServer, firefoxServer, webkitServer] = servers;
  provide("browserEndpoints", {
    chromium: chromiumServer.wsEndpoint(),
    firefox: firefoxServer.wsEndpoint(),
    webkit: webkitServer.wsEndpoint(),
  });
  return async () => {
    await Promise.all(servers.map((server) => server.close()));
  };
};
