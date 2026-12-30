// Where the e2e cases' projects get this repository's packages from: their sources (`packages/`), or
// with `E2E="--packed"` the packed ones, in a `node_modules` as a user has them (`tmp/packed/`,
// written as the run starts: `./packPackages.ts`). What's only there: the build, and what Vite and
// Storybook do with a file in `node_modules` alone (cached for good, never watched, its imports not
// looked at). The harness (`../features/support/`) links and loads them by this file only: a module
// that keeps state must be the copy the case's project runs. Main and worker.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runOptions } from "./runOptions.ts";

/** A package's folder in `packages/`. */
export type PackageName =
  "cucumber-runtime" | "vitest-cucumber" | "storybook-cucumber";

const repository = path.resolve(import.meta.dirname, "../..");

/** Whether the run is on the packed packages. */
export const { packed } = runOptions;

/** The packed packages' own folder: their tarballs and their `node_modules`. */
export const packedDir = path.join(repository, "tmp/packed");

/** `name`'s sources' folder. */
export const sourceFolder = (name: PackageName) =>
  path.join(repository, "packages", name);

/** `name`'s folder as a user's `node_modules` has it. */
export const packedFolder = (name: PackageName) =>
  path.join(packedDir, "node_modules/@lotun", name);

/** `name`'s folder in this run. */
export const packageFolder = (name: PackageName) =>
  packed ? packedFolder(name) : sourceFolder(name);

/** The file of `name`'s module `module` (its path in `src/`, no extension) in this run. */
export const moduleFile = (name: PackageName, module: string) =>
  packed
    ? path.join(packedFolder(name), "dist", `${module}.mjs`)
    : path.join(sourceFolder(name), "src", `${module}.ts`);

/** `name`'s module `module` in this run, the copy its project's packages import. */
export const loadModule = async <Module>(name: PackageName, module: string) =>
  (await import(pathToFileURL(moduleFile(name, module)).href)) as Module;
