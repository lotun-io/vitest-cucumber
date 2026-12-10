// Node mode's host (`../platform/host.ts`): the runtime's settings (`./environment.ts`); with
// `compatibility` naming cucumber, the support code imported with cucumber's calls recorded
// (`./cucumberSupport.ts`). Without it, a support load that fails while cucumber is loaded is the
// plugin's error, cucumber's its cause: cucumber's code called without `compatibility` (cucumber's
// own error then, its builder not running, says nothing of the plugin). A call's place its stack's
// first frame, which the worker has mapped to its source already.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { createRequire } from "node:module";
import path from "node:path";
import { pluginError } from "../../utils/errors.ts";
import { slash } from "../../utils/slash.ts";
import type { Host } from "../platform/host.ts";
import { pathOf } from "../support/recording.ts";
import { withCucumberSupport } from "./cucumberSupport.ts";
import { nodeEnvironment } from "./environment.ts";

/** Where `stack`'s first frame is: its file from the project's root (`cwd`), its line and column. */
export const locationOf = (
  stack: string,
  cwd: string,
): DefinitionLocation | undefined => {
  const [first] = parseStacktrace(stack, { ignoreStackEntries: [] });
  if (!first) {
    return undefined;
  }
  const file = pathOf(first.file);
  const root = `${slash(cwd).replace(/\/$/, "")}/`;
  return {
    uri: file.startsWith(root) ? file.slice(root.length) : file,
    line: first.line,
    column: first.column,
  };
};

/** Whether `feature`'s support code is written for cucumber too. */
const withCucumber = ({ options }: Parameters<Host["loadSupport"]>[0]) =>
  options.compatibility?.includes("@cucumber/cucumber") ?? false;

/** Whether cucumber is loaded in the worker (its entry, resolved from `cwd`, in `require.cache`). */
const isCucumberLoaded = (cwd: string) => {
  const require = createRequire(path.join(cwd, "package.json"));
  try {
    return require.resolve("@cucumber/cucumber") in require.cache;
  } catch {
    return false;
  }
};

export const nodeHost: Host = {
  environment: nodeEnvironment,
  loadSupport: async (feature, importSupport) => {
    if (withCucumber(feature)) {
      await withCucumberSupport(feature.cwd, importSupport);
      return;
    }
    try {
      await importSupport();
    } catch (error) {
      throw isCucumberLoaded(feature.cwd)
        ? pluginError(
            `the support code calls @cucumber/cucumber: to run it, add defineSupport({ compatibility: ["@cucumber/cucumber"] }) to a support file`,
            { cause: error, stack: "" },
          )
        : error;
    }
  },
  locate: (cwd) => (stacks) =>
    Promise.resolve(stacks.map((stack) => locationOf(stack, cwd))),
};
