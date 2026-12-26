// The package's sources (its tests aside) run in any JavaScript environment and stand on their own:
// no `node:*` module, no import of `@cucumber/cucumber` (its types neither), no state at a module's
// top level (each runtime has its own: `let` there would be every runtime's), no `IdGenerator` of
// cucumber's (its `uuid()` runs on a secure page only: `../utils/idGenerator.ts`).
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
  // An import of it (its types too); the name alone is a convention's (`"@cucumber/cucumber"`).
  {
    what: "`@cucumber/cucumber`",
    pattern: /(?:from\s+|import\(\s*|require\(\s*)["']@cucumber\/cucumber["'/]/,
  },
  { what: "a top-level `let` (module state)", pattern: /^(export )?let /m },
  {
    what: "cucumber's `IdGenerator`",
    pattern: /\bIdGenerator\b[^;]*from\s+["']@cucumber\/messages["']/,
  },
])("no source imports or has $what", ({ pattern }) => {
  expect(
    sources.filter(({ code }) => pattern.test(code)).map(({ file }) => file),
  ).toEqual([]);
});
