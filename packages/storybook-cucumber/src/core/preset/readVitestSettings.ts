// The process of its own that reads the Storybook project's Vitest settings (`./vitestSettings.ts`
// starts it and has why): the Vitest config of the folder `argv[2]` resolved by Vitest, nothing of it
// run, and the project named `argv[3]`'s timeouts and tags sent back, or what failed. A tag another
// project defines is every project's, but the project's own, as in the tests (the plugin's
// `tagDefinitions`). Of each tag only what a timeout needs: a build publishes it.
// Run as a script, imported by nobody; stopped by who started it once it answered (the config's plugins
// may keep it alive), or ended with it (a build that fails before the answer). Main only, in a process
// of its own.
import { tagDefinitions } from "@lotun/vitest-cucumber/internal/core";
import type { VitestTimeouts } from "@lotun/vitest-cucumber/internal/platform";
import { resolveConfig } from "vitest/node";

/** What the process sends back: the settings, none of a project the config hasn't, or a failure. */
export type ReadSettings =
  { settings: VitestTimeouts | undefined } | { failure: string };

const read = async (
  root: string,
  projectName: string,
): Promise<ReadSettings> => {
  const { test } = await resolveConfig({ root });
  const configs = test.resolvedProjects.map(
    ({ projectConfig }) => projectConfig,
  );
  const project = configs.find(({ name }) => name === projectName);
  if (!project) {
    return { settings: undefined };
  }
  const { hookTimeout, testTimeout } = project;
  const tags = [...tagDefinitions([project, test, ...configs]).values()].map(
    ({ name, timeout, priority }) => ({ name, timeout, priority }),
  );
  return { settings: { hookTimeout, testTimeout, tags } };
};

// eslint-disable-next-line n/no-process-exit -- the point: nobody is left to stop it.
process.once("disconnect", () => process.exit());
const [, , root = "", projectName = ""] = process.argv;
const answer = await read(root, projectName).catch(
  (error: unknown): ReadSettings => ({
    failure: error instanceof Error ? error.message : String(error),
  }),
);
process.send?.(answer);
