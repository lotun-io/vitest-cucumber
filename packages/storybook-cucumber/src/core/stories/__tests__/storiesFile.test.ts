import { featureFilePattern } from "@lotun/vitest-cucumber/internal/core";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { PresetOptions } from "../../project.ts";
import type { Indexer, IndexInput } from "../indexEntries.ts";
import {
  readStoriesFile,
  storiesByText,
  storiesIndexersOf,
  type StoriesIndexers,
} from "../storiesFile.ts";
import { csfIndexer, csfIndexers } from "./csfIndexer.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "stories-file-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Writes stories file `name` (its `lines`) in the root; its path. */
const write = (name: string, lines: string[]) => {
  const file = path.join(root, name);
  writeFileSync(file, lines.join("\n"));
  return file;
};

/** The indexers `indexers` as a project gives them. */
const indexersOf =
  (...indexers: Indexer[]): StoriesIndexers =>
  () =>
    Promise.resolve(indexers);

/**
 * An indexer of files `test` matches, giving `inputs` (each a story) with the title `makeTitle`
 * makes of `title`; each call recorded in `calls`.
 */
const indexerOf = (
  test: RegExp,
  inputs: Pick<
    IndexInput,
    "exportName" | "subtype" | "name" | "tags" | "metaTags"
  >[],
  title?: string,
) => {
  const calls: string[] = [];
  const indexer: Indexer = {
    test,
    createIndex: (fileName, { makeTitle }) => {
      calls.push(fileName);
      return Promise.resolve(
        inputs.map((input) => ({
          type: "story",
          title: makeTitle(title),
          ...input,
        })),
      );
    },
  };
  return { indexer, calls };
};

describe("a stories file, read by the project's indexers", () => {
  test("CSF, by Storybook's CSF indexer: its exports, the meta's title, id and tags, each story's own tags (a meta's tag it repeats kept, `play-fn` not)", async () => {
    const file = write("Button.stories.ts", [
      `export default { title: "Parts/Button", id: "button", tags: ["meta", "shared"] };`,
      `export const Primary = { tags: ["own", "shared"] };`,
      `export const Played = { play: async () => {} };`,
    ]);
    const { content, stories } = await readStoriesFile(file, csfIndexers);
    expect(content).toContain("Parts/Button");
    expect(stories).toEqual({
      exports: ["Primary", "Played"],
      title: "Parts/Button",
      id: "button",
      metaTags: ["meta", "shared"],
      tags: { Primary: ["own", "shared"], Played: [] },
    });
  });

  test("no title written: none (Storybook's automatic one is the caller's)", async () => {
    const file = write("Plain.stories.ts", [
      "export default {};",
      "export const A = {};",
    ]);
    const { stories } = await readStoriesFile(file, csfIndexers);
    expect(stories).toEqual({
      exports: ["A"],
      metaTags: [],
      tags: { A: [] },
    });
  });

  test("an empty file: no stories, no title (Storybook's CSF indexer skips it)", async () => {
    const file = write("Empty.stories.ts", ["  "]);
    expect((await readStoriesFile(file, csfIndexers)).stories).toEqual({
      exports: [],
      metaTags: [],
      tags: {},
    });
  });

  test("Svelte CSF's entries: its tag ends the meta's and each story's, each story's own tags without it", async () => {
    const file = write("Button.stories.svelte", ["<script module></script>"]);
    const svelte = indexerOf(/\.svelte$/, [
      {
        exportName: "Primary",
        tags: ["meta", "own", "svelte-csf-v5"],
        metaTags: ["meta", "svelte-csf-v5"],
      },
      {
        exportName: "Other",
        tags: ["meta", "svelte-csf-v5", "play-fn"],
        metaTags: ["meta", "svelte-csf-v5"],
      },
    ]);
    const { stories } = await readStoriesFile(
      file,
      indexersOf(csfIndexer, svelte.indexer),
    );
    expect(stories).toEqual({
      exports: ["Primary", "Other"],
      metaTags: ["meta", "svelte-csf-v5"],
      tags: { Primary: ["own"], Other: [] },
    });
  });

  test("the first indexer that takes the file reads it, as Storybook picks one; its title the one written", async () => {
    const file = write("Card.stories.custom", ["custom"]);
    const first = indexerOf(/\.custom$/, [{ exportName: "A" }], "Custom/Card");
    const second = indexerOf(/\.custom$/, [{ exportName: "B" }]);
    const { stories } = await readStoriesFile(
      file,
      indexersOf(csfIndexer, first.indexer, second.indexer),
    );
    expect(stories).toEqual({
      exports: ["A"],
      title: "Custom/Card",
      metaTags: [],
      tags: { A: [] },
    });
    expect(first.calls).toEqual([file]);
    expect(second.calls).toEqual([]);
  });

  test("an indexer that writes no `metaTags`: every tag the story's own (combined the same)", async () => {
    const file = write("Old.stories.custom", ["custom"]);
    const old = indexerOf(/\.custom$/, [
      { exportName: "A", tags: ["meta", "own"] },
    ]);
    const { stories } = await readStoriesFile(file, indexersOf(old.indexer));
    expect(stories.metaTags).toEqual([]);
    expect(stories.tags).toEqual({ A: ["meta", "own"] });
  });

  test("a factory story's tests and docs entries: not stories", async () => {
    const file = write("Factory.stories.custom", ["custom"]);
    const factory = indexerOf(/\.custom$/, [
      { exportName: "Primary" },
      { exportName: "Primary", subtype: "test", name: "renders" },
    ]);
    const docs: Indexer = {
      test: /\.custom$/,
      createIndex: async (fileName, options) => [
        ...(await factory.indexer.createIndex(fileName, options)),
        { type: "docs", exportName: "Docs" },
      ],
    };
    const { stories } = await readStoriesFile(file, indexersOf(docs));
    expect(stories.exports).toEqual(["Primary"]);
  });

  test("a file no indexer takes: its error", async () => {
    const file = write("Button.tsx", ["export const Button = () => null;"]);
    await expect(readStoriesFile(file, csfIndexers)).rejects.toThrow(
      `no indexer of Storybook's takes ${file}`,
    );
  });

  test("kept by its text: read again once it's another; a read that fails isn't kept", async () => {
    const file = write("Kept.stories.custom", ["one"]);
    let fail = true;
    const calls: string[] = [];
    const indexer: Indexer = {
      test: /\.custom$/,
      createIndex: (fileName) => {
        calls.push(fileName);
        if (fail) {
          fail = false;
          return Promise.reject(new Error("failed"));
        }
        return Promise.resolve([{ type: "story", exportName: "A" }]);
      },
    };
    const cache = storiesByText();
    const indexers = indexersOf(indexer);
    await expect(readStoriesFile(file, indexers, cache)).rejects.toThrow(
      "failed",
    );
    expect(
      (await readStoriesFile(file, indexers, cache)).stories.exports,
    ).toEqual(["A"]);
    await readStoriesFile(file, indexers, cache);
    expect(calls).toHaveLength(2);
    write("Kept.stories.custom", ["two"]);
    await readStoriesFile(file, indexers, cache);
    expect(calls).toHaveLength(3);
  });
});

describe("a project's indexers, from Storybook's presets", () => {
  /** Storybook's options whose presets give `indexers` (`asks` counted), or fail at the first ask. */
  const optionsOf = (indexers: Indexer[], { failFirst = false } = {}) => {
    const asked: string[] = [];
    const options = {
      configDir: path.join(root, ".storybook"),
      presets: {
        apply: (key: string) => {
          asked.push(key);
          return failFirst && asked.length === 1
            ? Promise.reject(new Error("main.ts failed"))
            : Promise.resolve(indexers);
        },
      },
    } as unknown as PresetOptions;
    return { options, asked };
  };

  test("its presets' `experimental_indexers` but ours (a feature file is no stories file), asked once", async () => {
    const ours: Indexer = {
      test: featureFilePattern,
      createIndex: () => Promise.resolve([]),
    };
    const { options, asked } = optionsOf([ours, csfIndexer]);
    const indexers = storiesIndexersOf(options);
    expect(asked).toEqual([]);
    expect(await indexers()).toEqual([csfIndexer]);
    expect(await indexers()).toEqual([csfIndexer]);
    expect(asked).toEqual(["experimental_indexers"]);
  });

  test("an ask that fails: the read's error, and the next read asks again", async () => {
    const { options, asked } = optionsOf([csfIndexer], { failFirst: true });
    const indexers = storiesIndexersOf(options);
    await expect(indexers()).rejects.toThrow("main.ts failed");
    expect(await indexers()).toEqual([csfIndexer]);
    expect(asked).toHaveLength(2);
  });
});
