// The e2e run's browsers (the e2e project's `globalSetup`): a browser server per Playwright engine
// the run uses, for the whole run, which every nested Vitest in browser mode connects to
// (`../features/support/harness.ts`'s `browserOptions`), each opening its own context and pages: no
// browser launched per Vitest. Chromium always (browser mode's, story tests', Storybook's UI);
// Firefox and WebKit only where the project's files (its `include` and `exclude`, the command
// line's `--exclude` too, not its filters) have one of their modes' (`e2e/features/<mode>-<engine>/`:
// CI excludes them, `docs/content/developers/issues.mdx` 49). Idle, all three hold ~400 MB (PSS,
// measured 2026-12-04: Chromium 119, Firefox 243, WebKit 57). Their endpoints provided to the workers
// (`browserEndpoints`); closed as the run ends. Firefox keeps its permissions and certificates in
// memory, not in its profile's files: a context's profile written to disk under load timed out a
// connection on Windows ("Failed to connect to the browser session", vitest-dev/vitest#11800's
// thread, 2026-11-24).
import { chromium, firefox, webkit } from "playwright";
import type { TestProject } from "vitest/node";
import type { Engine } from "../types/cases.ts";

declare module "vitest" {
  interface ProvidedContext {
    /** The run's browser servers' WebSocket endpoints, by engine: Chromium's, and those launched. */
    browserEndpoints: Record<"chromium", string> &
      Partial<Record<Engine, string>>;
  }
}

/** Whether `files` have a file of one of `engine`'s modes (a folder `<mode>-<engine>`). */
const hasModeOf = (files: string[], engine: Engine) =>
  files.some((file) =>
    file.split(/[\\/]/).some((segment) => segment.endsWith(`-${engine}`)),
  );

export default async (project: TestProject) => {
  const { testFiles } = await project.globTestFiles();
  const [chromiumServer, firefoxServer, webkitServer] = await Promise.all([
    chromium.launchServer({ headless: true }),
    hasModeOf(testFiles, "firefox")
      ? firefox.launchServer({
          headless: true,
          firefoxUserPrefs: {
            "permissions.memory_only": true,
            "security.nocertdb": true,
          },
        })
      : undefined,
    hasModeOf(testFiles, "webkit")
      ? webkit.launchServer({ headless: true })
      : undefined,
  ]);
  project.provide("browserEndpoints", {
    chromium: chromiumServer.wsEndpoint(),
    ...(firefoxServer && { firefox: firefoxServer.wsEndpoint() }),
    ...(webkitServer && { webkit: webkitServer.wsEndpoint() }),
  });
  return async () => {
    await Promise.all(
      [chromiumServer, firefoxServer, webkitServer].map((server) =>
        server?.close(),
      ),
    );
  };
};
