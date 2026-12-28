// `storybook`: the Storybook steps' placeholders as the support code defines them, each
// `{string}` under another name, and its World, the running story. Its types: each case a TypeScript
// program of its own (the plugin's `src/__tests__/typeErrors.ts`), the two packages their sources.
import { builtInParameterType } from "@lotun/vitest-cucumber/internal/platform";
import { fileURLToPath } from "node:url";
import { describe, expect, test, vi } from "vitest";
import { typeErrorsOf } from "../../../../vitest-cucumber/src/__tests__/typeErrors.ts";
import { runStory } from "../story.ts";
import { storybook, type StorybookWorld } from "../storybookExtension.ts";

// The first case reads TypeScript's libraries and the packages' `src/` (seconds on a busy CI runner).
vi.setConfig({ testTimeout: 30_000 });

const sourceOf = (file: string) =>
  fileURLToPath(new URL(file, import.meta.url));

/** The type errors of a program of `files`, the two packages their sources. */
const typeErrors = (files: Record<string, string>) =>
  typeErrorsOf(files, {
    "@lotun/vitest-cucumber": sourceOf(
      "../../../../vitest-cucumber/src/index.ts",
    ),
    "@lotun/vitest-cucumber/internal/platform": sourceOf(
      "../../../../vitest-cucumber/src/worker/platform/internal.ts",
    ),
    "@lotun/storybook-cucumber": sourceOf("../index.ts"),
  });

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
    Symbol.for("@lotun/vitest-cucumber:extension")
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
      "support.ts(22): TS2339",
      "support.ts(23): TS2344",
      "steps.ts(4): TS2339",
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
