// A project that emits declarations (`declaration`, `composite`) and exports its support
// (`defineSupport()`'s), a stage of each builder, an extension, the functions taken from the
// support or the root's, or a value typed by cucumber's messages (a hook's `pickle`, `Status`):
// TypeScript writes each one's inferred type, which it can name only by what
// `@lotun/vitest-cucumber` exports (`../../index.ts`'s builder types, cucumber's message types by
// `../@cucumber/messages.ts`'s entry; TS2883 without them); the addon's entries too
// (`@lotun/storybook-cucumber`'s, the plugin's options by its `/config`). The project is
// `e2e/declarations/src/` (CI compiles it against the packed packages), copied into a folder of its
// own (a local install there would be the tarball's), the packages seen as dependencies, under
// `node_modules` (kept where they're linked: `preserveSymlinks`): a file of the project's own would
// be named by a relative path, which never fails. Each package of this repository is a folder of its
// `package.json`, a junction to its `src/` and, by their real paths, its dependencies: through a
// junction to the whole package, Windows looks for pnpm's relative links from the junction's own
// folder, and every type of theirs would be `any`. The addon's are the project's: the plugin it
// imports is the project's one, not another copy; React's types and addon-docs, with Storybook,
// are what the docs block and its template name.
import {
  copyFileSync,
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

// It reads TypeScript's libraries and the packages' `src/` (seconds on a busy CI runner).
vi.setConfig({ testTimeout: 30_000 });

const root = fileURLToPath(new URL("../../../../..", import.meta.url));
const packages = path.join(root, "packages");
const cases = path.join(root, "e2e", "declarations", "src");
const folder = mkdtempSync(path.join(tmpdir(), "declarations-"));

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Links the folder `target` at `link`: a junction, which Windows makes without rights of its own. */
const linkFolder = (target: string, link: string) => {
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(target, link, "junction");
};

/** The package `source` of this repository at `destination`, without its dependencies. */
const placePackage = (source: string, destination: string) => {
  linkFolder(path.join(source, "src"), path.join(destination, "src"));
  copyFileSync(
    path.join(source, "package.json"),
    path.join(destination, "package.json"),
  );
};

/** The package `source` of this repository at `destination`, its dependencies in its own `node_modules`. */
const installPackage = (source: string, destination: string) => {
  placePackage(source, destination);
  const { dependencies, peerDependencies } = JSON.parse(
    readFileSync(path.join(source, "package.json"), "utf8"),
  ) as Partial<
    Record<"dependencies" | "peerDependencies", Record<string, string>>
  >;
  for (const name of Object.keys({ ...dependencies, ...peerDependencies })) {
    const dependency = realpathSync(path.join(source, "node_modules", name));
    const install =
      path.dirname(dependency) === packages ? installPackage : linkFolder;
    install(dependency, path.join(destination, "node_modules", name));
  }
};

/** The program's own errors (`file(line): TScode`) and its declarations, by file. */
const emit = (files: Record<string, string>) => {
  const addon = path.join(packages, "storybook-cucumber");
  const installed = path.join(folder, "node_modules");
  installPackage(
    path.join(packages, "vitest-cucumber"),
    path.join(installed, "@lotun", "vitest-cucumber"),
  );
  placePackage(addon, path.join(installed, "@lotun", "storybook-cucumber"));
  for (const name of ["@types/react", "@storybook/addon-docs", "storybook"]) {
    linkFolder(
      realpathSync(path.join(addon, "node_modules", name)),
      path.join(installed, name),
    );
  }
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
  // The project's own files alone, checked and written: the packages' are `lint:tsc`'s
  // (TypeScript's names have `/`, Windows' folder `\`: compared as paths).
  const errors = program
    .getSourceFiles()
    .filter(({ fileName }) => path.relative(folder, fileName) in files)
    .flatMap((file) =>
      [
        ...ts.getPreEmitDiagnostics(program, file),
        ...program.emit(file).diagnostics,
      ].map(({ start, code }) => {
        const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
        return `${path.basename(file.fileName)}(${line + 1}): TS${code}`;
      }),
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
    "PickleStep",
    "PickleTag",
    "PickleStepArgument",
  ]) {
    expect(declarations["messages.ts"]).toContain(`${messages}.${name}`);
  }
  expect(declarations["messages.ts"]).toContain(`${entry}.Result;`);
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
