import { expect, test } from "vitest";
import { frameFilterOf, pluginFolders } from "../../plugin/frames.ts";
import type { DevServer } from "../devServerLocate.ts";
import { devServerPrinter } from "../devServerPrinter.ts";

/** A dev server that served no module: a page's frames as they are. */
const vite = {
  config: { cacheDir: "/nowhere" },
  environments: {
    client: {
      moduleGraph: {
        getModuleByUrl: () => Promise.resolve(undefined),
        getModulesByFile: () => undefined,
        getModuleById: () => undefined,
      },
    },
  },
} as unknown as DevServer;

const [pluginSource = ""] = pluginFolders;

/** A page's error as the printer gets it (a copy: a plain object), its frames below the user's. */
const pageError = (message: string, cause?: unknown) => ({
  name: "Error",
  message,
  stack: [
    `Error: ${message}`,
    "    at step (/root/features/steps.ts:3:9)",
    `    at run (${pluginSource}worker/runner/run.ts:1:1)`,
    "    at more (/root/features/other.ts:1:1)",
  ].join("\n"),
  ...(cause !== undefined && { cause }),
});

test("Vitest's printing of a page's error and its cause chain: frames from the project's root, cut by the `onStackTrace` given (the plugin's and those below), no ANSI codes", async () => {
  const print = devServerPrinter(vite, {
    root: "/root",
    onStackTrace: frameFilterOf({ backtrace: false }),
  });
  const text = await print(
    pageError("the order failed", pageError("the cart didn't load")),
    { codeFrame: true },
  );
  expect(text).toMatch(
    /^Error: the order failed\n ❯ step features\/steps.ts:3:9\n/,
  );
  expect(text).toContain(
    "Caused by: Error: the cart didn't load\n ❯ step features/steps.ts:3:9",
  );
  expect(text).not.toContain("run.ts");
  expect(text).not.toContain("other.ts");
  expect(text).not.toContain("\u001b[");
});

test("`backtrace`: every frame kept", async () => {
  const print = devServerPrinter(vite, {
    root: "/root",
    onStackTrace: frameFilterOf({ backtrace: true }),
  });
  const text = await print(pageError("boom"), { codeFrame: false });
  expect(text).toContain("worker/runner/run.ts:1:1");
  expect(text).toContain("features/other.ts:1:1");
});

test("a plugin built on this one's own folder (`ownFolders`): its frames cut too", async () => {
  const error = pageError("boom");
  error.stack = error.stack.replace(
    `${pluginSource}worker/runner/run.ts`,
    "/addon/dist/story.mjs",
  );
  const print = devServerPrinter(vite, {
    root: "/root",
    onStackTrace: frameFilterOf({
      backtrace: false,
      ownFolders: ["/addon"],
    }),
  });
  const text = await print(error, { codeFrame: false });
  expect(text).toContain("features/steps.ts:3:9");
  expect(text).not.toContain("story.mjs");
  expect(text).not.toContain("other.ts");
});
