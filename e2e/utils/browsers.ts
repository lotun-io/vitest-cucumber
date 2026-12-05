// The e2e run's browsers (the e2e project's `globalSetup`): a browser server per Playwright engine,
// Chromium, Firefox and WebKit, for the whole run, which every nested Vitest in browser mode
// connects to (`../features/support/harness.ts`'s `browserOptions`), each opening its own context
// and pages: no browser launched per Vitest. Idle, all three hold ~400 MB (PSS, measured
// 2026-12-04: Chromium 119, Firefox 243, WebKit 57). Their endpoints provided to the workers
// (`browserEndpoints`); closed as the run ends.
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
    firefox.launchServer({ headless: true }),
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
