import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "vite";
import { expect, test, vi } from "vitest";
import { foldersToWatch, watchFolders } from "../foldersToWatch.ts";

const root = path.resolve("/repo/apps/web");

/** The folders of `globs` in the project at `root`, with `/`, from `/repo`. */
const foldersOf = (
  globs: string[],
  filter: (folder: string) => boolean = () => true,
) =>
  foldersToWatch({ root, globs, filter }).map((folder) =>
    path.relative(path.resolve("/repo"), folder).replaceAll(path.sep, "/"),
  );

test.each([
  ["a glob", ["../ui/steps/**/*.ts"], ["apps/ui/steps"]],
  ["one of the project's own", ["features/**/*.ts"], ["apps/web/features"]],
  ["a folder", ["../ui/steps"], ["apps/ui/steps"]],
  ["a file", ["../ui/steps.ts"], ["apps/ui/steps.ts"]],
  ["a wildcard folder", ["../*/steps/**/*.ts"], ["apps"]],
  ["braces", ["../{ui,cart}/**/*.ts"], ["apps"]],
  ["escaped characters", ["../ui \\(old\\)/**/*.ts"], ["apps/ui (old)"]],
  ["a negated one", ["../ui/**/*.ts", "!../ui/old/**"], ["apps/ui"]],
  [
    "one named like another",
    ["../ui/*.ts", "../ui-kit/*.ts"],
    ["apps/ui", "apps/ui-kit"],
  ],
  ["none", [], []],
])("the folder of %s", (_what, globs, folders) => {
  expect(foldersOf(globs)).toEqual(folders);
});

test("the `filter`: the folders it takes alone, one in a folder it leaves out too", () => {
  const all = path.resolve("/repo/apps/ui");
  expect(
    foldersOf(["../ui/**/*.ts", "../ui/a/*.ts"], (folder) => folder !== all),
  ).toEqual(["apps/ui/a"]);
});

test("a Vite server tells of a file added outside its root, once its folder is watched; its root isn't added again", async () => {
  // By its real path, as Vite has its root: macOS' and CI's Windows' temporary folder is another name of it.
  const folder = await mkdtemp(
    path.join(await realpath(tmpdir()), "watch-folders-"),
  );
  const project = path.join(folder, "web");
  const shared = path.join(folder, "shared");
  await Promise.all([mkdir(project), mkdir(shared)]);
  const server = await createServer({
    root: project,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const add = vi.spyOn(server.watcher, "add");
    const added: string[] = [];
    server.watcher.on("add", (file) => added.push(path.dirname(file)));
    watchFolders({
      server,
      root: project,
      globs: ["features/**/*.ts", "../shared/**/*.ts"],
    });
    expect(add.mock.calls).toEqual([[[shared]]]);
    // A file written while the watcher still reads the folder is one it had: another each time.
    let count = 0;
    await vi.waitFor(
      async () => {
        count += 1;
        await writeFile(path.join(shared, `steps${String(count)}.ts`), "");
        expect(added).toContain(shared);
      },
      { timeout: 4000, interval: 100 },
    );
  } finally {
    await server.close();
    await rm(folder, { recursive: true, force: true });
  }
});
