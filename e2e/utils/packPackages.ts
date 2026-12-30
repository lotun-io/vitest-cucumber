// The packed packages of an `E2E="--packed"` run (the e2e project's `globalSetup`, before its browsers;
// nothing without it): the three packed as they're published (each one's `prepack` builds it), so
// never older than the sources, and unpacked into `tmp/packed/node_modules/@lotun/`. Each has a
// `node_modules` of its own with a link to what it declares, its dependencies and its peers, as
// pnpm gives it: the repository's own copies, so the plugin's Vitest is the harness's. An import of
// a package it doesn't declare fails, unless the repository's root has it. Where they are, for the
// harness: `./packages.ts`. Main only.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, symlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  packed,
  packedDir,
  packedFolder,
  sourceFolder,
  type PackageName,
} from "./packages.ts";

const run = promisify(execFile);

const names: PackageName[] = [
  "cucumber-runtime",
  "vitest-cucumber",
  "storybook-cucumber",
];

/** Packs `name`, unpacks it as a user's install does, and links what it declares. */
const packPackage = async (name: PackageName) => {
  const packs = path.join(packedDir, "packs", name);
  await mkdir(packs, { recursive: true });
  // pnpm is a `.cmd` on Windows, which only a shell runs.
  await run("pnpm", ["pack", "--pack-destination", packs], {
    cwd: sourceFolder(name),
    shell: process.platform === "win32",
  });
  const [tarball] = await readdir(packs);
  if (tarball === undefined) {
    throw new Error(`pnpm pack wrote no tarball of ${name} in ${packs}`);
  }
  const folder = packedFolder(name);
  await mkdir(folder, { recursive: true });
  // Relative paths: a `tar` takes `C:` for a host.
  await run(
    "tar",
    [
      "-xzf",
      path.relative(folder, path.join(packs, tarball)).replaceAll("\\", "/"),
      "--strip-components=1",
    ],
    { cwd: folder },
  );
  const { dependencies = {}, peerDependencies = {} } = JSON.parse(
    await readFile(path.join(folder, "package.json"), "utf8"),
  ) as Partial<
    Record<"dependencies" | "peerDependencies", Record<string, string>>
  >;
  for (const dependency of Object.keys({
    ...dependencies,
    ...peerDependencies,
  })) {
    // This repository's: next to it.
    if (dependency.startsWith("@lotun/")) {
      continue;
    }
    const installed = path.join(sourceFolder(name), "node_modules", dependency);
    if (!existsSync(installed)) {
      throw new Error(
        `${name} declares ${dependency}, which isn't installed in its folder: pnpm install`,
      );
    }
    const link = path.join(folder, "node_modules", dependency);
    await mkdir(path.dirname(link), { recursive: true });
    await symlink(installed, link, "junction");
  }
};

export default async () => {
  if (!packed) {
    return;
  }
  await rm(packedDir, { recursive: true, force: true, maxRetries: 10 });
  await Promise.all(names.map(packPackage));
};
