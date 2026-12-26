// The e2e topics (`../cases/<topic>/`): a folder each, its `_meta.ts` (`meta`, its default export:
// its description, its modes; its named exports the files its cases share) and a case per file (`testCase`,
// its default export, its name its own), in its files' order; a file named `_…` isn't a case. Read
// in Node, by the generator (`./generate.ts`).
import { readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Case, Meta, Topic } from "../types/cases.ts";
import { camelCase } from "./cases.ts";

/** `e2e/cases/`. */
const casesDir = path.join(path.dirname(import.meta.dirname), "cases");

/** A module's default export. */
const defaultOf = async <T>(file: string) =>
  ((await import(pathToFileURL(file).href)) as { default: T }).default;

/** The topic named `name`: its folder read, its `_meta.ts`, its cases by their files' names. */
export const loadTopic = async (name: string): Promise<Topic> => {
  const dir = path.join(casesDir, name);
  if (!camelCase.test(name)) {
    throw new Error(`the topic folder e2e/cases/${name} isn't camelCase`);
  }
  const { description, modes } = await defaultOf<Meta>(
    path.join(dir, "_meta.ts"),
  );
  const files = (await readdir(dir))
    .filter((file) => file.endsWith(".ts") && !file.startsWith("_"))
    .sort();
  const names = new Set<string>();
  const cases: Case[] = [];
  for (const file of files) {
    if (!camelCase.test(file.slice(0, -".ts".length))) {
      throw new Error(
        `the case file e2e/cases/${name}/${file} isn't camelCase`,
      );
    }
    const testCase = await defaultOf<Case>(path.join(dir, file));
    if (names.has(testCase.name)) {
      throw new Error(
        `two cases of e2e/cases/${name} are named "${testCase.name}"`,
      );
    }
    names.add(testCase.name);
    cases.push(testCase);
  }
  return { name, description, modes, cases };
};

/** Every topic, by its folder's name. */
export const loadTopics = async () => {
  const entries = await readdir(casesDir, { withFileTypes: true });
  const topics: Topic[] = [];
  for (const entry of entries
    .filter((candidate) => candidate.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    topics.push(await loadTopic(entry.name));
  }
  return topics;
};
