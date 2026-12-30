import { EventEmitter } from "node:events";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { type WatchedVitest, watchVitest } from "../vitestWatcher.ts";

/** A Vitest, watching or not, its root server's watcher an event emitter. */
const vitestOf = (watch: boolean) => {
  const add = vi.fn();
  const watcher = Object.assign(new EventEmitter(), { add });
  return {
    add,
    watcher,
    vitest: {
      config: { watch },
      vite: { watcher, config: { root: "/repo/web" } },
    } as unknown as WatchedVitest,
  };
};

/** A project of that Vitest, its support files in its own folder and in one next to Vitest's root. */
const project = {
  root: "/repo/web/cart",
  globs: ["steps/**/*.ts", "../../shared/**/*.ts"],
};

test("the folders of its support files outside Vitest's root (not the project's) are watched too", () => {
  const { vitest, add } = vitestOf(true);
  watchVitest(vitest, { ...project, listener: vi.fn() });
  expect(add.mock.calls).toEqual([[[path.resolve("/repo/shared")]]]);
});

test("a watching Vitest's watcher: every file added, changed or deleted to the listener", () => {
  const listener = vi.fn();
  const { vitest, watcher } = vitestOf(true);
  watchVitest(vitest, { ...project, listener });
  watcher.emit("add", "/a.ts");
  watcher.emit("unlink", "/b.ts");
  watcher.emit("change", "/c.ts");
  expect(listener.mock.calls).toEqual([
    ["add", "/a.ts"],
    ["unlink", "/b.ts"],
    ["change", "/c.ts"],
  ]);
});

test("a Vitest that doesn't watch (`vitest run`): nothing listened to", () => {
  const { vitest, watcher, add } = vitestOf(false);
  watchVitest(vitest, { ...project, listener: vi.fn() });
  expect(watcher.listenerCount("change")).toBe(0);
  expect(add).not.toHaveBeenCalled();
});
