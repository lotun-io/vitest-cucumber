// The package's sources (its tests aside) run in any JavaScript environment and stand on their own:
// no `node:*` module, nothing of `@cucumber/cucumber`'s (its types neither), no state at a module's
// top level (each runtime has its own: `let` there would be every runtime's).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const src = path.resolve(import.meta.dirname, "..");

/** The package's source files, its tests' folders left out. */
const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter(
    (file) =>
      file.endsWith(".ts") && !file.split(path.sep).includes("__tests__"),
  )
  .map((file) => ({ file, code: readFileSync(path.join(src, file), "utf8") }));

test("there are sources to check", () => {
  expect(sources.length).toBeGreaterThan(10);
});

test.for([
  {
    what: "a `node:*` module",
    pattern: /from\s+["']node:|import\(\s*["']node:/,
  },
  { what: "`@cucumber/cucumber`", pattern: /["']@cucumber\/cucumber["'/]/ },
  { what: "a top-level `let` (module state)", pattern: /^(export )?let /m },
])("no source imports or has $what", ({ pattern }) => {
  expect(
    sources.filter(({ code }) => pattern.test(code)).map(({ file }) => file),
  ).toEqual([]);
});
