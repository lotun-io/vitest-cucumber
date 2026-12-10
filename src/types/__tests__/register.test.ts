// The root's `Given`, `When`, … typed by what a project registers (`Register`, `../api.ts`): each
// case a TypeScript program of its own (a `Register` in the repo's program would type every file of
// it), its files in a folder of their own, `@lotun/vitest-cucumber` this package's `src/index.ts`.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, test } from "vitest";

const entry = fileURLToPath(new URL("../../index.ts", import.meta.url));
const folders: string[] = [];

afterAll(() => {
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** The type errors of a program of `files` (name → text), each `file(line): TScode`. */
const typeErrors = (files: Record<string, string>) => {
  const folder = mkdtempSync(path.join(tmpdir(), "register-"));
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
      paths: { "@lotun/vitest-cucumber": [entry] },
    },
  );
  return ts.getPreEmitDiagnostics(program).flatMap(({ file, start, code }) => {
    // The program's own files only (TypeScript's names have `/`, Windows' folder `\`: compared as paths).
    const relative = file && path.relative(folder, file.fileName);
    if (
      !file ||
      !relative ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      return [];
    }
    const { line } = file.getLineAndCharacterOfPosition(start ?? 0);
    return [`${path.basename(file.fileName)}(${line + 1}): TS${code}`];
  });
};

const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const support = defineSupport({
  context: ({ parameters }: { parameters: { baseUrl: string } }) => ({
    parameters,
    db: undefined as string | undefined,
  }),
  // Its context typed by \`context\`'s return.
  world: async (context) => ({ cart: [] as string[], url: context.parameters.baseUrl }),
  parameterTypes: {
    color: { regexp: /red|blue/, transformer: (_world, s) => s as "red" | "blue" },
  },
});

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`;

describe("Register", () => {
  test("the root's functions have the registered support's World, parameter types and run's context", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": support,
        // Never imports world.ts: the program has it.
        "steps.ts": `
import { After, BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("{int} {color} apples", (world, count, color) => {
  world.cart.push(\`\${count.toFixed()} \${color === "red" ? "red" : "blue"}\`);
});
After((world) => {
  world.cart.length = 0;
  world.url.startsWith("http");
});
BeforeAll((context) => {
  context.parameters.baseUrl.startsWith("http");
  context.db = "up";
});
`,
      }),
    ).toEqual([]);
  });

  test("a mistake against the registered types is an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": support,
        "steps.ts": `
import { BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("an apple", (world) => {
  world.basket.push("apple");
});
Given("{color} apples", (_world, color) => {
  const count: number = color;
});
BeforeAll(({ parameters }) => {
  parameters.port.toFixed();
});
`,
      }),
    ).toEqual([
      "steps.ts(5): TS2339",
      "steps.ts(8): TS2322",
      "steps.ts(11): TS2339",
    ]);
  });

  test("nothing registered: the World and the run's context are unknown, the built-in types typed", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { BeforeAll, Given } from "@lotun/vitest-cucumber";

Given("{int} apples", (world, count) => {
  count.toFixed();
  world.cart.push("apple");
});
BeforeAll((context) => {
  context.parameters;
});
`,
      }),
    ).toEqual(["steps.ts(6): TS18046", "steps.ts(9): TS18046"]);
  });

  test("without `context` and `world`: both `undefined`", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { BeforeAll, Given } = defineSupport();

Given("an apple", (world) => {
  const none: undefined = world;
  world.cart;
});
BeforeAll((context) => {
  const none: undefined = context;
  context.parameters;
});
`,
      }),
    ).toEqual(["steps.ts(8): TS18048", "steps.ts(12): TS18048"]);
  });
});
