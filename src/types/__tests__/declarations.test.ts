// A project that emits declarations (`declaration`, `composite`) and exports its support
// (`defineSupport()`'s), a stage of each builder, an extension, the functions taken from the
// support or the root's, or a value typed by cucumber's messages (a hook's `pickle`, `Status`):
// TypeScript writes each one's inferred type, which it can name only by what
// `@lotun/vitest-cucumber` exports (`../../index.ts`'s builder types, cucumber's message types by
// `../@cucumber/messages.ts`'s entry; TS2883 without them); the addon's entries too
// (`@lotun/storybook-cucumber`'s, the plugin's options by its `/config`). The project is
// `e2e/declarations/src/` (CI compiles it against the packed packages), copied into a folder of its
// own (a local install there would be the tarball's), the packages seen as dependencies, under
// `node_modules` (junctions to this repository's folders, kept as such: `preserveSymlinks`; the
// addon a folder of its `package.json` and a junction to its `src/`, so the plugin it imports is
// the project's one, not its own link's, another copy; React's types and addon-docs, with
// Storybook, which the docs block and its template name, the addon's): a file of the project's own
// would be named by a relative path, which never fails.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, expect, test, vi } from "vitest";

// It compiles the plugin's whole `src/` (seconds on a busy CI runner).
vi.setConfig({ testTimeout: 30_000 });

const root = fileURLToPath(new URL("../../..", import.meta.url));
const cases = path.join(root, "e2e", "declarations", "src");
const folder = mkdtempSync(path.join(tmpdir(), "declarations-"));

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** The program's own errors (`file(line): TScode`) and its declarations, by file. */
const emit = (files: Record<string, string>) => {
  const addon = path.join(root, "packages", "storybook-cucumber");
  const installedAddon = path.join(
    folder,
    "node_modules",
    "@lotun",
    "storybook-cucumber",
  );
  const links = {
    "@lotun/vitest-cucumber": root,
    "@lotun/storybook-cucumber/src": path.join(addon, "src"),
    ...Object.fromEntries(
      ["@types/react", "@storybook/addon-docs", "storybook"].map((name) => [
        name,
        realpathSync(path.join(addon, "node_modules", name)),
      ]),
    ),
  };
  for (const [name, target] of Object.entries(links)) {
    const link = path.join(folder, "node_modules", name);
    mkdirSync(path.dirname(link), { recursive: true });
    // A junction: a folder's link Windows makes without rights of its own.
    symlinkSync(target, link, "junction");
  }
  writeFileSync(
    path.join(installedAddon, "package.json"),
    readFileSync(path.join(addon, "package.json")),
  );
  writeFileSync(
    path.join(folder, "package.json"),
    JSON.stringify({ type: "module" }),
  );
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(path.join(folder, name), text);
  }
  const outDir = path.join(folder, "out");
  const program = ts.createProgram(
    Object.keys(files).map((name) => path.join(folder, name)),
    {
      strict: true,
      declaration: true,
      emitDeclarationOnly: true,
      outDir,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2024,
      skipLibCheck: true,
      preserveSymlinks: true,
      types: [],
      // The addon's docs block (`/blocks`).
      jsx: ts.JsxEmit.ReactJSX,
    },
  );
  const { diagnostics } = program.emit();
  const errors = [...ts.getPreEmitDiagnostics(program), ...diagnostics].flatMap(
    ({ file, start, code }) => {
      // The program's own files only (TypeScript's names have `/`, Windows' folder `\`: compared as paths).
      const relative = file && path.relative(folder, file.fileName);
      if (
        !file ||
        !relative ||
        relative.startsWith("..") ||
        relative.startsWith("node_modules") ||
        path.isAbsolute(relative)
      ) {
        return [];
      }
      const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
      return [`${path.basename(file.fileName)}(${line + 1}): TS${code}`];
    },
  );
  // A file TypeScript wrote no declarations for (its error) reads as none: the errors tell why.
  const declarations = Object.fromEntries(
    Object.keys(files).map((name) => {
      const file = path.join(outDir, name.replace(/\.ts$/, ".d.ts"));
      return [name, existsSync(file) ? readFileSync(file, "utf8") : ""];
    }),
  );
  return { errors, declarations };
};

test("the cases of `e2e/declarations/`: declarations written, each type named by the package's entries", () => {
  const { errors, declarations } = emit(
    Object.fromEntries(
      readdirSync(cases)
        .filter((name) => name.endsWith(".ts"))
        .map((name) => [name, readFileSync(path.join(cases, name), "utf8")]),
    ),
  );
  expect(errors).toEqual([]);
  const entry = 'import("@lotun/vitest-cucumber")';
  for (const name of [
    "Support<",
    "TypesStage<",
    "Extension<",
    "DefineStep<",
    "DefineHook<",
    "DefineRunHook<",
  ]) {
    expect(declarations["support.ts"]).toContain(`${entry}.${name}`);
  }
  expect(declarations["steps.ts"]).toContain(`${entry}.Extension<`);
  const messages = 'import("@lotun/vitest-cucumber/@cucumber/messages")';
  for (const name of [
    "Pickle",
    "GherkinDocument",
    "TestStepResult",
    "PickleStep",
    "PickleTag",
    "PickleStepArgument",
  ]) {
    expect(declarations["messages.ts"]).toContain(`${messages}.${name}`);
  }
  expect(declarations["data.ts"]).toContain(`${entry}.DocString`);
  expect(declarations["data.ts"]).toContain(`${messages}.PickleTable`);
  // `Status` by its own name (a copy of cucumber's enum would be named by cucumber's).
  expect(declarations["messages.ts"]).toMatch(
    /^import \{\s*Status\b[^}]*\} from "@lotun\/vitest-cucumber";$/m,
  );
  expect(declarations["messages.ts"]).toContain(
    "export declare const status: typeof Status;",
  );
  expect(declarations["messages.ts"]).toContain(
    "export declare const failed = Status.FAILED;",
  );
  // The addon entry's options by the plugin's public `/config`, never an `/internal/…` entry.
  expect(declarations["storybook.ts"]).toContain(
    'import("@lotun/vitest-cucumber/config").CucumberOptions',
  );
  // The addon's World, and its story's base, by the addon's public entry.
  expect(declarations["storybook.ts"]).toContain(
    'import("@lotun/storybook-cucumber").StorybookWorld',
  );
  expect(declarations["storybook.ts"]).toContain(
    'import("@lotun/storybook-cucumber").BaseStoryContext',
  );
  // The docs block's children's `Source` props by addon-docs' public entry.
  expect(declarations["storybook.ts"]).toContain(
    'import("@storybook/addon-docs/blocks").SourceProps',
  );
  // Nothing named by a path into the package or by cucumber's own, nothing lost to `any`.
  expect(Object.values(declarations).join("\n")).not.toMatch(
    /@lotun\/(vitest|storybook)-cucumber\/(src|dist|internal)\/|node_modules|"@cucumber\/messages"|\bany\b/,
  );
});
