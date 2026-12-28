import path from "node:path";
import { expect, test, vi } from "vitest";
import type { TestProject, Vitest } from "vitest/node";
import { rerunEveryFeature } from "../watchReruns.ts";

const root = path.resolve("/p");

/** A watching Vitest of `projects`, each with its test files: what it was told changed. */
const watching = (...projects: string[][]) => {
  const onFileChange = vi.fn();
  const vitest = { watcher: { onFileChange } } as unknown as Vitest;
  return {
    onFileChange,
    vitest,
    projects: new Set(
      projects.map(
        (testFiles) =>
          ({
            globTestFiles: () => Promise.resolve({ testFiles }),
          }) as unknown as TestProject,
      ),
    ),
  };
};

test("every feature file: each of the projects' test files that is one, once", async () => {
  const a = path.join(root, "features/a.feature");
  const b = path.join(root, "features/b.feature.md");
  const { onFileChange, vitest, projects } = watching(
    [a, path.join(root, "src/unit.test.ts")],
    [a, b],
  );
  await rerunEveryFeature(vitest, projects);
  expect(onFileChange.mock.calls).toEqual([[a], [b]]);
});

test("no Vitest open: nothing", async () => {
  await expect(
    rerunEveryFeature(undefined, new Set()),
  ).resolves.toBeUndefined();
});
