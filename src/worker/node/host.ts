// Node mode's host (`../platform/host.ts`): the runtime's settings (`./environment.ts`), and a
// call's place, its stack's first frame, which the worker has mapped to its source already.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { slash } from "../../utils/slash.ts";
import type { Host } from "../platform/host.ts";
import { pathOf } from "../support/recording.ts";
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

export const nodeHost: Host = {
  environment: nodeEnvironment,
  locate: (cwd) => (stacks) =>
    Promise.resolve(stacks.map((stack) => locationOf(stack, cwd))),
};
