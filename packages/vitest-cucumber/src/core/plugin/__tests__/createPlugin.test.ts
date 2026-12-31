import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import { mergeConfig, type Plugin } from "vitest/config";
import { pluginError } from "../../../utils/errors.ts";
import { browserMode } from "../../browserMode.ts";
import { nodeMode } from "../../nodeMode.ts";
import { stringify } from "../../utils/stringify.ts";
import { createPlugin } from "../createPlugin.ts";
import type { PluginExtension } from "../extension.ts";
import type { FrameFilter } from "../frames.ts";

const root = path.resolve(import.meta.dirname, "../../../..");

/** An extension of the plugin (Storybook's story tests'), its folder its own frames'. */
const extension: PluginExtension = {
  packageName: "@lotun/storybook-cucumber",
  folder: path.join(root, "packages", "storybook-cucumber"),
  setUp: () => ({ featureModule: () => Promise.resolve({ code: "" }) }),
};

/** A user's frame, the plugin's own, the extension's. */
const frames = [
  path.join(root, "features", "support", "steps.ts"),
  path.join(root, "src", "worker", "platform", "featureRunner.ts"),
  path.join(extension.folder, "src", "worker", "feature.ts"),
].map((file) => ({ file, line: 1, column: 1, method: "" }));

/**
 * A project's stack filter with `plugins` in it, as Vite makes it: each one's `config` hook in
 * order, given the config so far, then each one's `configResolved`, given the whole.
 */
const filterOf = (
  plugins: Plugin[],
  onStackTrace?: FrameFilter,
): FrameFilter => {
  let config = mergeConfig({}, { test: { onStackTrace } });
  for (const plugin of plugins) {
    const hook = plugin.config as (config: object) => object;
    config = mergeConfig(config, hook(config));
  }
  for (const plugin of plugins) {
    const hook = plugin.configResolved as (config: object) => void;
    hook(Object.assign(config, { root, plugins }));
  }
  return (config as { test: { onStackTrace: FrameFilter } }).test.onStackTrace;
};

/** The plugin's own instance (`createPlugin`'s first plugin). */
const instanceOf = (...args: Parameters<typeof createPlugin>): Plugin => {
  const [instance] = createPlugin(...args);
  if (!instance) {
    throw new Error("no instance");
  }
  return instance;
};

const kept = (filter: FrameFilter) => {
  const error: Parameters<FrameFilter>[0] = {
    name: "Error",
    message: "a step failed",
  };
  return frames.map((frame) => filter(error, frame) !== false);
};

test("an inherited `cucumber()` that steps aside for an extension's applies none of its options: the extension's `backtrace` holds", () => {
  const plain = instanceOf({ import: [], backtrace: false });
  const extended = instanceOf({ import: [], backtrace: true }, extension);
  expect(kept(filterOf([plain, extended]))).toEqual([true, true, true]);
});

test("the extension's own frames cut as its own instance cuts them, whatever the inherited one says", () => {
  const plain = instanceOf({ import: [], backtrace: true });
  const extended = instanceOf({ import: [], backtrace: false }, extension);
  // An error whose first frame is the user's: every internal frame from the first one on cut.
  expect(kept(filterOf([plain, extended]))).toEqual([true, false, false]);
});

test("the user's own `onStackTrace` still applies through an instance that steps aside", () => {
  const plain = instanceOf({ import: [], backtrace: false });
  const extended = instanceOf({ import: [], backtrace: true }, extension);
  const filter = filterOf([plain, extended], (_, frame) =>
    frame.file.endsWith("steps.ts") ? false : undefined,
  );
  expect(kept(filter)).toEqual([false, true, true]);
});

test("browser mode's packages are named to Vite in Vitest alone: in the app's `vite dev`, Vite finds the app's own", () => {
  const plugin = instanceOf({ import: ["features/support"] });
  const optimizeDepsWith = (...plugins: { name: string }[]) => {
    const hook = plugin.config as (config: object) => {
      optimizeDeps?: { entries: string[] };
    };
    const test = { browser: { enabled: true } };
    return hook({ plugins: [plugin, plugins], test }).optimizeDeps;
  };
  expect(optimizeDepsWith({ name: "vitest:config" })?.entries).toEqual([
    "features/support",
  ]);
  expect(optimizeDepsWith({ name: "react" })).toBeUndefined();
});

/** Two projects' folders, each with a support file of its own. */
const twoRoots = () => {
  const folder = mkdtempSync(path.join(tmpdir(), "create-plugin-"));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  return ["a", "b"].map((name) => {
    const projectRoot = path.join(folder, name);
    mkdirSync(path.join(projectRoot, "support"), { recursive: true });
    writeFileSync(path.join(projectRoot, "support", `${name}.ts`), "");
    return projectRoot;
  });
};

/** `plugin` in the project at `projectRoot`, its config resolved: what its feature file is made into. */
const projectOf = (plugin: Plugin, projectRoot: string, browser = false) => {
  const config = {
    root: projectRoot,
    plugins: [plugin],
    server: { fs: { allow: [] } },
    test: { browser: { enabled: browser } },
  };
  (plugin.configResolved as (config: object) => void)(config);
  return async () => {
    const made = (await Reflect.apply(
      plugin.transform as unknown as (...args: string[]) => unknown,
      { environment: { getTopLevelConfig: () => config } },
      [
        "Feature: F\n  Scenario: S\n    Given a step\n",
        path.join(projectRoot, "f.feature"),
      ],
    )) as { code: string };
    return made.code;
  };
};

test("one plugin in two projects: each feature file made with its own project's support files and mode, whichever was resolved last", async () => {
  const [a = "", b = ""] = twoRoots();
  const plugin = instanceOf({ import: ["support"] });
  // Both resolved before either's feature file is made, as Vitest does.
  const [inA, inB] = [projectOf(plugin, a), projectOf(plugin, b, true)];
  const [codeA, codeB] = [await inA(), await inB()];
  expect(codeA).toContain("support/a.ts");
  expect(codeA).not.toContain("support/b.ts");
  expect(codeA).toContain(stringify(nodeMode.runtime));
  expect(codeB).toContain("support/b.ts");
  expect(codeB).not.toContain("support/a.ts");
  expect(codeB).toContain(stringify(browserMode.runtime));
});

test("an extension is set up once per project, with the project's own root", () => {
  const [a = "", b = ""] = twoRoots();
  const setUp = vi.fn(extension.setUp);
  const plugin = instanceOf({ import: [] }, { ...extension, setUp });
  projectOf(plugin, a);
  projectOf(plugin, b);
  expect(setUp.mock.calls.map(([core]) => core.root())).toEqual([a, b]);
});

test("an extension's module of a feature file that can't be made is the file's error, as the plugin's own is", async () => {
  const [a = ""] = twoRoots();
  const plugin = instanceOf(
    { import: [] },
    {
      ...extension,
      setUp: () => ({
        featureModule: () => Promise.reject(pluginError("no such story")),
      }),
    },
  );
  const code = await projectOf(plugin, a)();
  expect(code).toContain("failFeature(");
  expect(code).toContain("no such story");
});
