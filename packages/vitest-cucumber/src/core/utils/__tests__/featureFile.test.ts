import { expect, test } from "vitest";
import { isFeatureFile } from "../featureFile.ts";

test("a feature file: `.feature` or `.feature.md`", () => {
  expect(isFeatureFile("/p/a.feature")).toBe(true);
  expect(isFeatureFile("/p/a.feature.md")).toBe(true);
  expect(isFeatureFile("/p/a.md")).toBe(false);
  expect(isFeatureFile("/p/a.feature.ts")).toBe(false);
});

test("a module id with a query isn't a feature file's own module: Vite's (`?raw`, `?url`, …)", () => {
  for (const query of ["?raw", "?import&raw", "?url", "?inline", "?worker"]) {
    expect(isFeatureFile(`/p/a.feature${query}`)).toBe(false);
  }
});
