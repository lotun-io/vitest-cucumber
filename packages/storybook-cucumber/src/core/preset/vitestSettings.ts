// The Storybook project's timeouts and tags, for Storybook's own UI: Vitest's `testTimeout`,
// `hookTimeout` and `tags`, as its story tests have them, written into the page's support module
// (`./supportModule.ts`).
//
// - Which config: the one Storybook's Vitest addon starts its Vitest on (its `VitestManager`): from the
//   config folder's parent up to the project's root, the first Vitest or Vite config whose text names
//   Storybook's plugin, else the first there is. Which project: the one `storybookTest` names after the
//   config folder there.
// - Read in a process of its own (`./readVitestSettings.ts`): `storybookTest` gives nothing without
//   `VITEST`, which must not be set in Storybook's: with it, `storybookTest` in a `vite.config.ts`
//   breaks the preview (`docs/content/developers/issues.mdx` 62). `NODE_ENV` as `vitest` has it, a
//   build's being `production`. What it prints is dropped: the config's plugins say it again as the
//   tests run.
// - What can't be read is the addon's error: a build stops, `storybook dev` shows it in each feature's
//   story (`./previewPlugin.ts`): never limits other than the tests'.
// Main only.
import type { VitestTimeouts } from "@lotun/vitest-cucumber/internal/platform";
import { fork } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { slash } from "../../utils/slash.ts";
import { getProjectRoot } from "../storybook.ts";
import { addonError } from "../utils/errors.ts";
import { ownModule } from "../utils/ownModule.ts";
import type { ReadSettings } from "./readVitestSettings.ts";

/** The names a Vitest config file may have, as Storybook's Vitest addon looks for them. */
const configNames = [
  "mts",
  "mjs",
  "cts",
  "cjs",
  "ts",
  "tsx",
  "js",
  "jsx",
].flatMap((extension) => [
  `vitest.config.${extension}`,
  `vite.config.${extension}`,
]);

/** `from` and the folders above it, up to `last`. */
const foldersUp = (from: string, last: string): string[] => {
  const parent = path.dirname(from);
  return from === last || parent === from
    ? [from]
    : [from, ...foldersUp(parent, last)];
};

/** The folder whose Vitest config has the Storybook project of `configDir`, looked for up to `last`. */
export const vitestRootOf = (configDir: string, last: string) => {
  const files = foldersUp(path.dirname(configDir), last)
    .flatMap((folder) => configNames.map((name) => path.join(folder, name)))
    .filter((file) => existsSync(file));
  const file =
    files.find((each) =>
      /storybookTest|@storybook\/addon-vitest/.test(readFileSync(each, "utf8")),
    ) ?? files[0];
  return file === undefined ? undefined : path.dirname(file);
};

/** What the process says of `root`'s project `projectName`. */
const settingsIn = (root: string, projectName: string) =>
  new Promise<ReadSettings>((resolve) => {
    const child = fork(
      ownModule("core/preset/readVitestSettings"),
      [root, projectName],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          VITEST: "true",
          VITEST_STORYBOOK: "true",
        },
        // None of Storybook's own (a debugger's port), `Infinity` as it is, its output kept.
        execArgv: [],
        serialization: "advanced",
        silent: true,
      },
    );
    let printed = "";
    child.stdout?.resume();
    child.stderr?.on("data", (text) => {
      printed += String(text);
    });
    child.once("message", (answer) => {
      resolve(answer as ReadSettings);
      child.kill();
    });
    child.once("error", ({ message }) => {
      resolve({ failure: message });
    });
    // After its message, if it sent one.
    child.once("close", () => {
      resolve({ failure: printed.trim() || "its process ended early" });
    });
  });

/** The timeouts and tags of the Storybook project of `configDir`, or the error of what can't be read. */
export const vitestSettingsOf = async (
  configDir: string,
): Promise<{ settings: VitestTimeouts } | { error: Error }> => {
  const folder = path.resolve(configDir);
  const root = vitestRootOf(folder, path.resolve(getProjectRoot()));
  if (root === undefined) {
    return {
      error: addonError(
        "no Vitest config found for the timeouts and tags, add one with Storybook's storybookTest plugin",
      ),
    };
  }
  const read = await settingsIn(root, `storybook:${slash(folder)}`);
  if ("failure" in read) {
    return {
      error: addonError(
        `the Vitest config in ${root} can't be read for the timeouts and tags\n${read.failure}`,
      ),
    };
  }
  return read.settings
    ? { settings: read.settings }
    : {
        error: addonError(
          `the Vitest config in ${root} has no project for this Storybook, add Storybook's storybookTest plugin to one (its configDir: ${folder})`,
        ),
      };
};
