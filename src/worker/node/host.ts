// Node mode's host (`../platform/host.ts`): the runtime's settings (`./environment.ts`); with
// `compatibility` naming cucumber, the support code imported with cucumber's calls recorded
// (`./cucumberSupport.ts`) and cucumber's API: its own `World` (where the support code makes none)
// and `DataTable` (`instanceof` with the one cucumber's code imports), a World's attachment
// functions making none (`./noAttachments.ts`: the plugin reads no messages, a project annotates
// its Vitest tests itself); a call's place its stack's first frame, which the worker has mapped to
// its source already.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { slash } from "../../utils/slash.ts";
import type { Host } from "../platform/host.ts";
import { pathOf } from "../support/recording.ts";
import { withCucumberSupport } from "./cucumberSupport.ts";
import { nodeEnvironment } from "./environment.ts";
import { noAttachments } from "./noAttachments.ts";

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
  options.compatibility.includes("@cucumber/cucumber");

export const nodeHost: Host = {
  environment: nodeEnvironment,
  loadSupport: async (feature, importSupport) => {
    if (!withCucumber(feature)) {
      await importSupport();
      return undefined;
    }
    await withCucumberSupport(feature.cwd, importSupport);
    const { World, DataTable } = await import("@cucumber/cucumber");
    return { World, DataTable, attachments: () => noAttachments };
  },
  locate: (cwd) => (stacks) =>
    Promise.resolve(stacks.map((stack) => locationOf(stack, cwd))),
};
