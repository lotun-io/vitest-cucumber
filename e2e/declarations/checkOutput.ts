// The declarations `tsc` wrote (`dist/`), read for what TypeScript lets through without an error: a
// type named by a path into a package (`node_modules`, its `dist/`: a CommonJS file's, a `baseUrl`'s),
// by cucumber's own package (the project has none) or by an entry for the addon alone
// (`/internal/…`, no semver of its own), and a type lost to `any` (an export of the package's
// declarations that names nothing: `docs/content/developers/issues.mdx` 50). Each found is printed,
// then the run fails.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const dist = path.join(import.meta.dirname, "dist");
const wrong = [
  { pattern: /node_modules|\/dist\//, reason: "a path into a package" },
  { pattern: /"@cucumber\/messages"/, reason: "cucumber's own package" },
  {
    pattern: /\/internal\//,
    reason: "an entry with no semver (`/internal/…`)",
  },
  { pattern: /\bany\b/, reason: "a type lost to `any`" },
];

const found = readdirSync(dist)
  .filter((name) => name.endsWith(".d.ts"))
  .flatMap((name) =>
    readFileSync(path.join(dist, name), "utf8")
      .split("\n")
      .flatMap((line, index) =>
        wrong
          .filter(({ pattern }) => pattern.test(line))
          .map(
            ({ reason }) => `${name}:${index + 1}: ${reason}: ${line.trim()}`,
          ),
      ),
  );

if (found.length > 0) {
  console.error(found.join("\n"));
  process.exitCode = 1;
} else {
  console.log("declarations: every type named by the package's entries");
}
