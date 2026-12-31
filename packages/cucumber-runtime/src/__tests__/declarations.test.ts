// A project that emits declarations (`declaration`, `composite`) and exports a runtime and what it gives:
// TypeScript writes their types, which it can name only by what `@lotun/cucumber-runtime` exports, never
// by the packages the runtime alone depends on (TS2742 and TS2883 under pnpm). The project is a folder of its own,
// the runtime a dependency under its `node_modules`: its `package.json`, and links to its `src/` and its
// own dependencies (kept where they're linked: `preserveSymlinks`), as the plugin's test of the same name
// has it, which says why. Node.js.
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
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

// It reads TypeScript's libraries and the package's `src/` (seconds on a busy CI runner).
vi.setConfig({ testTimeout: 30_000 });

const source = fileURLToPath(new URL("../..", import.meta.url));
const folder = mkdtempSync(path.join(tmpdir(), "runtime-declarations-"));

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Links the folder `target` at `link`: a junction, which Windows makes without rights of its own. */
const linkFolder = (target: string, link: string) => {
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(target, link, "junction");
};

/** The runtime under the project's `node_modules`, its dependencies in its own. */
const installRuntime = () => {
  const installed = path.join(
    folder,
    "node_modules",
    "@lotun",
    "cucumber-runtime",
  );
  linkFolder(path.join(source, "src"), path.join(installed, "src"));
  const manifest = path.join(source, "package.json");
  copyFileSync(manifest, path.join(installed, "package.json"));
  const { dependencies } = JSON.parse(readFileSync(manifest, "utf8")) as {
    dependencies: Record<string, string>;
  };
  for (const name of Object.keys(dependencies)) {
    linkFolder(
      realpathSync(path.join(source, "node_modules", name)),
      path.join(installed, "node_modules", name),
    );
  }
};

test("what a project exports of a runtime (itself, a scenario's test case, a parameter type registry): each type is the package's", () => {
  installRuntime();
  writeFileSync(
    path.join(folder, "package.json"),
    JSON.stringify({ type: "module" }),
  );
  const file = path.join(folder, "runtime.ts");
  writeFileSync(
    file,
    `import {
  createParameterTypeRegistry,
  createPreset,
  createRuntime,
  type ScenarioRun,
} from "@lotun/cucumber-runtime";

const { convention, settings } = createPreset("@cucumber/cucumber");

export const runtime = createRuntime({
  calls: [],
  conventions: { "@cucumber/cucumber": convention },
  settings,
});
export const testCaseOf = ({ testCase }: ScenarioRun) => testCase;
export const registry = createParameterTypeRegistry();
`,
  );
  const program = ts.createProgram([file], {
    strict: true,
    declaration: true,
    emitDeclarationOnly: true,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2024,
    skipLibCheck: true,
    preserveSymlinks: true,
    types: [],
  });
  const written = program.getSourceFile(file);
  let declarations = "";
  const { diagnostics } = program.emit(written, (_name, text) => {
    declarations = text;
  });
  expect(
    [...ts.getPreEmitDiagnostics(program, written), ...diagnostics].map(
      ({ messageText }) => ts.flattenDiagnosticMessageText(messageText, "\n"),
    ),
  ).toEqual([]);
  expect(declarations).toBe(
    `import { type ScenarioRun } from "@lotun/cucumber-runtime";
export declare const runtime: import("@lotun/cucumber-runtime").Runtime;
export declare const testCaseOf: ({ testCase }: ScenarioRun) => import("@lotun/cucumber-runtime").TestCase | undefined;
export declare const registry: import("@lotun/cucumber-runtime").ParameterTypeRegistry;
`,
  );
});
