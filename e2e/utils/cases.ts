// The e2e cases' types and their functions: `config` (a named config: whatever needs a Vitest of
// its own, `../cases/configs.ts`), `meta` (a topic's `_meta.ts`: its description) and `testCase` (a
// case file's default export: its name, its project, its checks, `expect`, from `./expect/`).
// Plain data: the generator (`./generate.ts`, the topics read by `./topics.ts`) writes them as
// feature files, whose steps (`../steps/`) run them on the harness (`../support/harness.ts`).
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import type { TestUserConfig } from "vitest/node";

/** The modes a case runs in (each a generated feature file's folder). */
export type Mode = "node";
export const modes: readonly Mode[] = ["node"];

/** A named config: what needs a Vitest of its own. */
export interface Config {
  name: string;
  /** The plugin's options, over the base ones (`import`). */
  plugin?: Partial<CucumberOptions>;
  /** Vitest's test options, over the base ones (`include`). */
  vitest?: TestUserConfig;
  /** Files the config needs (a setup file, …), by path from the project's root. */
  files?: Record<string, string>;
}

/** A Vitest test's state, as Vitest reports it. */
export type State = "passed" | "failed" | "skipped" | "pending";

/** An outline's placeholder (`<state>`): one of its examples' columns. */
export type Placeholder = `<${string}>`;

/**
 * Something a case's run is checked for (`./expect/`: `tests`, `testError`, `fileError`,
 * `output`): a step of the generated scenario.
 */
export interface Check {
  /** Its step's text (its keyword the generator's), then its data's lines (a table, a doc string). */
  step: string[];
}

export interface Case {
  /** Its scenario's name (two cases of a topic never alike). */
  name: string;
  /**
   * The project's files, by path from its root (`features/…`, its support code): each text from
   * the line after its backtick (`testCase` drops that first newline).
   */
  files: Record<string, string>;
  /**
   * Files written only once its Vitest is running (a user's new file, as a watcher sees it): their
   * tags never read as the project was set up.
   */
  added?: Record<string, string>;
  /** The modes it runs in. Default: every mode. */
  modes?: readonly Mode[];
  /** Its named config. Default: the base one (the mode's kept Vitest). */
  config?: Config;
  /**
   * Vitest's command line, as a user types it (`vitest run features/cart.feature:5`, `vitest list
   * -t Adding`): its filters, `-t`, `--staticParse`; any other option is a config's. Default:
   * `vitest run`.
   */
  command?: string;
  /** What its run is checked for, in order (`./expect/`): one or more. */
  expect: Check[];
  /**
   * Its variants, a Scenario Outline's rows (each the same columns): its name, files and `expect`
   * name them as `<column>`, which Gherkin fills in. A feature file of its project may then have
   * no `<…>` but a column (an outline of its own would be filled in too).
   */
  examples?: Record<string, string>[];
}

/** A topic's `_meta.ts`: what its cases show. */
export interface Meta {
  /** Its feature files' description. */
  description: string;
}

/** A topic: its folder's name, its `_meta.ts`, its cases in their files' order. */
export interface Topic {
  name: string;
  description: string;
  cases: Case[];
}

/** A camelCase name (a topic's, a config's, a case file's: a generated feature file's). */
export const camelCase = /^[a-z][a-zA-Z0-9]*$/;

/** A named config (its name the one it's exported as: camelCase). */
/**
 * Files as written in a case (each text starting on the line after its backtick, so it reads as
 * the file does): their first newlines dropped, each ending with one newline.
 */
const filesOf = (files: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(files).map(([file, text]) => [
      file,
      `${text.replace(/^\n+/, "").trimEnd()}\n`,
    ]),
  );

export const config = (name: string, definition: Omit<Config, "name">) => {
  if (!camelCase.test(name)) {
    throw new Error(`the config name "${name}" isn't camelCase`);
  }
  return {
    name,
    ...definition,
    ...(definition.files && { files: filesOf(definition.files) }),
  } satisfies Config;
};

/** A topic's `_meta.ts` (its default export). */
export const meta = (definition: Meta) => definition;

/** A case (its file's default export). */
export const testCase = (definition: Case) => ({
  ...definition,
  files: filesOf(definition.files),
  ...(definition.added && { added: filesOf(definition.added) }),
});
