// `storybook`: the Storybook steps' placeholders as the support code defines them, each
// `{string}` under another name, and its World, the running story. Its types: each case a TypeScript program of its own (a `Register`
// in the repo's program would type every file of it), the two packages their sources.
import { builtInParameterType } from "@lotun/vitest-cucumber/internal/platform";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, test, vi } from "vitest";
import { runStory } from "../story.ts";
import { storybook, type StorybookWorld } from "../storybookExtension.ts";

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

/**
 * What `extension` defines as a support adds it: each `.parameterType()` call's arguments, and its
 * `.world()` maker.
 */
const definedBy = (extension: object) => {
  const calls: [
    name: string,
    options: Record<string, unknown>,
    transformer: unknown,
  ][] = [];
  let world: (() => unknown) | undefined;
  const eb = {
    parameterType: (
      name: string,
      options: Record<string, unknown>,
      transformer: unknown,
    ) => {
      calls.push([name, options, transformer]);
      return eb;
    },
    world: (maker: () => unknown) => {
      world = maker;
      return eb;
    },
  };
  // Its function, under the plugin's registered key (`createExtension`'s).
  (extension as Record<symbol, (builder: unknown) => unknown>)[
    Symbol.for("@lotun/vitest-cucumber.extension")
  ](eb);
  return Object.assign(calls, { world: () => world?.() as StorybookWorld });
};

test("each placeholder {string}'s patterns and transform, its builder's { world } first, never in a snippet", () => {
  const { regexp } = builtInParameterType("string");
  const defined = definedBy(storybook);
  expect(
    defined.map(([name, { regexp, useForSnippets }]) => ({
      name,
      regexp,
      useForSnippets,
    })),
  ).toEqual(
    [
      "storybook:story",
      "storybook:storyUnmounted",
      "storybook:storiesFile",
    ].map((name) => ({ name, regexp, useForSnippets: false })),
  );
  const transformer = defined[0]?.[2] as (
    parameter: unknown,
    ...groups: (string | undefined)[]
  ) => string;
  // `{string}`'s groups: a double-quoted text's, then a single-quoted one's.
  expect(transformer({ world: true }, "Primary", undefined)).toBe("Primary");
  expect(
    transformer(
      { world: undefined },
      undefined,
      String.raw`Button\'s.stories.ts`,
    ),
  ).toBe("Button's.stories.ts");
});

describe("its World", () => {
  const { world } = definedBy(storybook);
  const context = {
    abortSignal: new AbortController().signal,
    id: "cart--empty",
    args: { label: "Pay" },
  };

  test("made in a story's play: story() its context itself, after the play too", async () => {
    let made: StorybookWorld | undefined;
    await runStory(context, () => {
      made = world();
      return Promise.resolve();
    });
    expect(made?.story()).toBe(context);
  });

  test("made where no story runs: story() throws, the World made", () => {
    const made = world();
    expect(() => made.story()).toThrow(
      new Error(
        "[@lotun/storybook-cucumber] the story is read in a scenario no story runs, read it in story tests or Storybook's preview",
      ),
    );
  });
});

describe("types", () => {
  const support = `
import { defineSupport } from "@lotun/vitest-cucumber";
import { storybook } from "@lotun/storybook-cucumber";

export const support = defineSupport((sb) =>
  sb.extend({ storybook }).world(() => ({ story: "" })),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`;

  test("the placeholders a string in the project's steps, by Register too, and in an extension extending it", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": support,
        "steps.ts": `
import { createExtension, Given } from "@lotun/vitest-cucumber";
import { storybook } from "@lotun/storybook-cucumber";

Given("the {storybook:story} story of {storybook:storiesFile}", ({ world }, story, file) => {
  world.story = story;
  file.startsWith("./");
});
Given("the unmounted {storybook:storyUnmounted} story", (_, story) => {
  const name: string = story;
  name.startsWith("P");
});
export const stories = createExtension((eb) =>
  eb
    .extend({ storybook })
    .world(() => ({ story: "" }))
    .define(({ Given }) => {
      Given("the {storybook:story} story", ({ world }, story) => {
        world.story = story;
      });
    }),
);
`,
      }),
    ).toEqual([]);
  });

  test("the story its framework's context by the project's word, the base without one, read by the World maker alone", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { storybook } from "@lotun/storybook-cucumber";

export interface CartStory {
  id: string;
  name: string;
  title: string;
  args: { total: number };
  abortSignal: AbortSignal;
  canvasElement: HTMLElement;
}

interface NotAStory {
  title: string;
}

export const support = defineSupport((sb) =>
  sb.extend({ storybook }).world(({ extensions }) => {
    const story = extensions.storybook.story();
    story.id.startsWith("cart");
    story.args.total;
    extensions.storybook.story<NotAStory>();
    return { story: extensions.storybook.story<CartStory>() };
  }),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`,
        "steps.ts": `
import { Given } from "@lotun/vitest-cucumber";

Given("the total", ({ world, extensions }) => {
  const total: number = world.story.args.total;
  world.story.canvasElement.textContent;
  total.toFixed();
  extensions;
});
`,
      }),
    ).toEqual([
      "steps.ts(4): TS2339",
      "support.ts(22): TS2339",
      "support.ts(23): TS2344",
    ]);
  });

  test("its names are the extension's: a project's own is an error", () => {
    expect(
      typeErrors({
        "package.json": `{ "type": "module" }`,
        "support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { storybook } from "@lotun/storybook-cucumber";

defineSupport((sb) =>
  sb.extend({ storybook }).parameterType("storybook:story", { regexp: /x/ }),
);
`,
      }),
    ).toEqual(["support.ts(6): TS2345"]);
  });
});
