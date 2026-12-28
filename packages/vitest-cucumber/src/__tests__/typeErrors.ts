// The type errors of a small TypeScript program, for the unit tests of types (the plugin's and the
// addon's): each a program of its own, since a `Register` in the repo's program would type every
// file of it. Its files are written in a folder of their own, removed after the test file. Fast by
// two things: what's outside the cases' folders (TypeScript's libraries, the packages' `src/`) is
// read once for a test file's every case, and only the case's own files are checked (the packages'
// are `lint:tsc`'s).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { afterAll } from "vitest";

const folders: string[] = [];

afterAll(() => {
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** Whether `file` is in `folder` (TypeScript's names have `/`, Windows' folder `\`: compared as paths). */
const isIn = (folder: string, file: string) => {
  const relative = path.relative(folder, file);
  return (
    relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)
  );
};

/** TypeScript's host, each file outside the cases' folders read once for every case. */
const host = ts.createCompilerHost({});
const readSourceFile = host.getSourceFile.bind(host);
const sharedFiles = new Map<string, ts.SourceFile | undefined>();
host.getSourceFile = (name, ...rest) => {
  if (folders.some((folder) => isIn(folder, name))) {
    return readSourceFile(name, ...rest);
  }
  if (!sharedFiles.has(name)) {
    sharedFiles.set(name, readSourceFile(name, ...rest));
  }
  return sharedFiles.get(name);
};

/**
 * The type errors of a program of `files` (name → text), each `file(line): TScode`, in the files'
 * order; `packages`: each package the files import, and its source's entry.
 */
export const typeErrorsOf = (
  files: Record<string, string>,
  packages: Record<string, string>,
) => {
  const folder = mkdtempSync(path.join(tmpdir(), "type-errors-"));
  folders.push(folder);
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(path.join(folder, name), text);
  }
  const program = ts.createProgram(
    Object.keys(files).map((name) => path.join(folder, name)),
    {
      strict: true,
      noEmit: true,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2024,
      allowImportingTsExtensions: true,
      skipLibCheck: true,
      paths: Object.fromEntries(
        Object.entries(packages).map(([name, entry]) => [name, [entry]]),
      ),
    },
    host,
  );
  return program
    .getSourceFiles()
    .filter(({ fileName }) => isIn(folder, fileName))
    .flatMap((file) =>
      ts.getPreEmitDiagnostics(program, file).map(({ start, code }) => {
        const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
        return `${path.basename(file.fileName)}(${line + 1}): TS${code}`;
      }),
    );
};
