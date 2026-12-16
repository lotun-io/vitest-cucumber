// `storybookExtension`: the Storybook steps' placeholders as the support code defines them, each
// `{string}` under another name. Its types: each case a TypeScript program of its own (a `Register`
// in the repo's program would type every file of it), the two packages their sources.
import { builtInParameterType } from "@lotun/vitest-cucumber/internal/platform";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, test, vi } from "vitest";
import { storybookExtension } from "../storybookPlaceholders.ts";

// Each case compiles the plugin's whole `src/` (seconds on a busy CI runner, the first one cold).
vi.setConfig({ testTimeout: 30_000 });

const sourceOf = (file: string) =>
  fileURLToPath(new URL(file, import.meta.url));
const pluginSource = sourceOf("../../../../../src/");
const folders: string[] = [];

afterAll(() => {
  for (const folder of folders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** The type errors of a program of `files` (name → text), each `file(line): TScode`. */
const typeErrors = (files: Record<string, string>) => {
  const folder = mkdtempSync(path.join(tmpdir(), "storybook-extension-"));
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
      paths: {
        "@lotun/vitest-cucumber": [path.join(pluginSource, "index.ts")],
        "@lotun/vitest-cucumber/internal/platform": [
          path.join(pluginSource, "worker/platform/internal.ts"),
        ],
        "@lotun/storybook-cucumber": [sourceOf("../../worker/index.ts")],
      },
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

test("each placeholder {string}'s patterns and transform, the World first, never in a snippet", () => {
  const { regexp } = builtInParameterType("string");
  expect(
    Object.entries(storybookExtension.parameterTypes).map(
      ([name, { regexp, useForSnippets }]) => ({
        name,
        regexp,
        useForSnippets,
      }),
    ),
  ).toEqual(
    [
      "storybook:story",
      "storybook:storyUnmounted",
      "storybook:storiesFile",
    ].map((name) => ({ name, regexp, useForSnippets: false })),
  );
  const { transformer } = storybookExtension.parameterTypes["storybook:story"];
  // `{string}`'s groups: a double-quoted text's, then a single-quoted one's.
  expect(transformer({ world: true }, "Primary", undefined as never)).toBe(
    "Primary",
  );
  expect(
    transformer(
      undefined,
      undefined as never,
      String.raw`Button\'s.stories.ts`,
    ),
  ).toBe("Button's.stories.ts");
});

describe("types", () => {
  const support = `
import { defineSupport } from "@lotun/vitest-cucumber";
import { storybookExtension } from "@lotun/storybook-cucumber";

export const support = defineSupport()
  .world(() => ({ story: "" }))
  .extend(storybookExtension);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`;

  test("the placeholders a string in the project's steps, by Register too", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": support,
        "steps.ts": `
import { Given } from "@lotun/vitest-cucumber";

Given("the {storybook:story} story of {storybook:storiesFile}", (world, story, file) => {
  world.story = story;
  file.startsWith("./");
});
Given("the unmounted {storybook:storyUnmounted} story", (_world, story) => {
  const name: string = story;
  name.startsWith("P");
});
`,
      }),
    ).toEqual([]);
  });

  test("its names are the extension's: a project's own is an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { storybookExtension } from "@lotun/storybook-cucumber";

defineSupport()
  .extend(storybookExtension)
  .extend({ parameterTypes: { "storybook:story": { regexp: /x/ } } });
`,
      }),
    ).toEqual(["world.ts(7): TS2322"]);
  });
});
