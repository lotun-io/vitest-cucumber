// A project that emits declarations (`declaration`, `composite`) and exports its `defineSupport()`
// chain, a stage of it, the functions taken from it or the root's, or a value typed by cucumber's
// messages (a hook's `pickle`, `Status`): TypeScript writes each one's inferred type, which it can
// name only by what `@lotun/vitest-cucumber` exports (`../../index.ts`'s chain types, cucumber's
// message types by `../@cucumber/messages.ts`'s entry; TS2883 without them). The project is
// `e2e/declarations/src/` (CI compiles it against the packed packages), copied into a folder of its
// own (a local install there would be the tarball's), the package seen as a dependency, under
// `node_modules` (a junction to this repository, kept as such: `preserveSymlinks`): a file of the
// project's own would be named by a relative path, which never fails.
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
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
  mkdirSync(path.join(folder, "node_modules", "@lotun"), { recursive: true });
  // A junction: a folder's link Windows makes without rights of its own.
  symlinkSync(
    root,
    path.join(folder, "node_modules", "@lotun", "vitest-cucumber"),
    "junction",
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
  const declarations = Object.fromEntries(
    Object.keys(files).map((name) => [
      name,
      readFileSync(path.join(outDir, name.replace(/\.ts$/, ".d.ts")), "utf8"),
    ]),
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
    "SupportBeforeContext",
    "SupportBeforeWorld<",
    "ExtendableSupport<",
    "ParameterArguments<",
    "DefineStep<",
    "DefineHook<",
    "DefineRunHook<",
  ]) {
    expect(declarations["chain.ts"]).toContain(`${entry}.${name}`);
  }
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
  // Nothing named by a path into the package or by cucumber's own, nothing lost to `any`.
  expect(Object.values(declarations).join("\n")).not.toMatch(
    /@lotun\/vitest-cucumber\/(src|dist)\/|node_modules|"@cucumber\/messages"|\bany\b/,
  );
});
