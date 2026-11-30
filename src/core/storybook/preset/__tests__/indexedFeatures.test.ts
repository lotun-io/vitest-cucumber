import path from "node:path";
import { expect, test } from "vitest";
import type { IndexInput } from "../../stories/indexEntries.ts";
import { createIndexedFeatures } from "../indexedFeatures.ts";

const card = path.join(process.cwd(), "src", "Card.feature");
const other = path.join(process.cwd(), "src", "Other.feature");
const entry = (exportName: string): IndexInput => ({
  type: "story",
  importPath: card,
  exportName,
  title: "Card/Feature: Card",
});

test("indexing gives the entries back and keeps them: a feature whose entries are the same isn't changed, one whose entries are others is, one Storybook never got is", async () => {
  const indexed = createIndexedFeatures();
  let entries = [entry("Primary")];
  const made: string[] = [];
  expect(
    await indexed.index(card, () => {
      made.push("card");
      return Promise.resolve(entries);
    }),
  ).toEqual([entry("Primary")]);
  // Indexed again the same: unchanged (as another feature joins its stories file without its label).
  expect(await indexed.changed([card, other])).toEqual([other]);
  expect(made).toEqual(["card", "card"]);
  // Another scenario: changed, every time asked, until Storybook indexes it again.
  entries = [entry("Primary"), entry("Secondary")];
  expect(await indexed.changed([card])).toEqual([card]);
  expect(await indexed.changed([card])).toEqual([card]);
  await indexed.index(card, () => Promise.resolve(entries));
  expect(await indexed.changed([card])).toEqual([]);
});

test("a feature that throws as it's indexed: the error thrown and kept, compared by its messages (not its stack, another by its caller)", async () => {
  const indexed = createIndexedFeatures();
  let message: string | undefined = "a broken feature";
  const make = () =>
    message === undefined
      ? Promise.resolve([entry("Primary")])
      : Promise.reject(
          new Error(message, { cause: new TypeError("its cause") }),
        );
  await expect(indexed.index(card, make)).rejects.toThrow("a broken feature");
  // The same error, made again from another call: unchanged.
  expect(await indexed.changed([card])).toEqual([]);
  // Another message: changed.
  message = "broken otherwise";
  expect(await indexed.changed([card])).toEqual([card]);
  await expect(indexed.index(card, make)).rejects.toThrow("broken otherwise");
  // Fixed: changed.
  message = undefined;
  expect(await indexed.changed([card])).toEqual([card]);
  // A file's paths, either spelling, are one feature (its import path).
  expect(await indexed.changed([card.split(path.sep).join("/")])).toEqual([
    card.split(path.sep).join("/"),
  ]);
  await indexed.index(card, make);
  expect(await indexed.changed([card.split(path.sep).join("/")])).toEqual([]);
});
