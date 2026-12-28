// Node mode's host (`../platform/host.ts`): the runtime's settings (`./environment.ts`), a call's
// place, its stack's first frame, which the worker has mapped to its source already, a warning,
// `console.warn`'s, and its change of the plugin's conventions (`./conventions.ts`).
// Node mode only.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";
import { parseStacktrace } from "@vitest/utils/source-map";
import { slash } from "../../utils/slash.ts";
import type { Host } from "../platform/host.ts";
import { nodeConventions } from "./conventions.ts";
import { nodeEnvironment } from "./environment.ts";

/** A frame's file as a path, with `/` (a `file:` URL's too). */
const pathOf = (file: string) => {
  if (!file.startsWith("file://")) {
    return slash(file);
  }
  const path = decodeURIComponent(new URL(file).pathname);
  // Windows: `/C:/…`.
  return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path;
};

/** Where `stack`'s first frame is: its file from the project's root (`cwd`), its line and column. */
const locationOf = (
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
  warn: (message) => {
    console.warn(message);
  },
  conventions: nodeConventions,
};
