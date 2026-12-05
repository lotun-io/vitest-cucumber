// The e2e cases' types and their functions: `config` (a named config: whatever needs a Vitest of
// its own, `../cases/configs.ts`), `meta` (a topic's `_meta.ts`: its description) and `testCase` (a
// case file's default export: its name, its project, its checks, `expect`, from `./expect/`).
// Plain data: the generator (`./generate.ts`, the topics read by `./topics.ts`) writes them as
// feature files, whose steps (`../features/steps/`) run them on the harness (`../features/support/harness.ts`).
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import type { Plugin } from "vitest/config";
import type { TestUserConfig } from "vitest/node";

/**
 * The modes a case runs in (each a generated feature file's folder): node mode, browser mode in
 * each of Playwright's engines (`browser` Chromium's).
 */
export type Mode = "node" | "browser" | "browser-firefox" | "browser-webkit";
export const modes: readonly Mode[] = [
  "node",
  "browser",
  "browser-firefox",
  "browser-webkit",
];

/**
 * A case's modes unless its topic names its own: node and Chromium's. The other engines' rows only
 * where they differ in what the plugin reads (a page's stacks: `errors`; `engines`).
 */
export const defaultModes: readonly Mode[] = ["node", "browser"];

/** Where a mode's tests run: Vitest's worker or a page. */
export type Host = "node" | "browser";

export const hostOf = (mode: Mode): Host =>
  mode === "node" ? "node" : "browser";

/** A Playwright engine. */
export type Engine = "chromium" | "firefox" | "webkit";

/** A browser mode's engine. */
export const engineOf = (mode: Mode): Engine =>
  mode === "browser-firefox"
    ? "firefox"
    : mode === "browser-webkit"
      ? "webkit"
      : "chromium";

/**
 * A file's text in each host (`byMode`): what only one can run (Node's file system, the page's
 * commands), the same file of each mode's project.
 */
export interface ModeTexts {
  byMode: Record<Host, string>;
}

/** A case's file: its text, or its text in each mode (`byMode`). */
export type FileText = string | ModeTexts;

/** A file's text in each mode. */
export const byMode = (texts: Record<Host, string>): ModeTexts => ({
  byMode: texts,
});

/** A file's text in `mode`. */
export const textIn = (text: FileText, mode: Mode) =>
  typeof text === "string" ? text : text.byMode[hostOf(mode)];

/** A named config: what needs a Vitest of its own. */
export interface Config {
  name: string;
  /** The plugin's options, over the base ones (`import`). */
  plugin?: Partial<CucumberOptions>;
  /** Vitest's test options, over the base ones (`include`). */
  vitest?: TestUserConfig;
  /** Files the config needs (a setup file, …), by path from the project's root; a text per mode (`byMode`). */
  files?: Record<string, FileText>;
  /** Vite plugins of the project's own, after the plugin's (`cucumber()`), as a user lists them. */
  plugins?: readonly Plugin[];
  /**
   * The project's own Vitest config file, by path from its root (one of `files`): Vitest loads it,
   * and nothing of the base config is given (its `include`, its `cucumber()`): the file has its own.
   */
  configFile?: string;
  /** Vitest's root, by path from the project's root (a package of a monorepo). Default: the project's. */
  root?: string;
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

/** A change of a watched project (a `watch` case's): a file saved, or deleted; its run's checks. */
export interface Change {
  /** The file, by path from the project's root. */
  file: string;
  /** Its new text (as a case's files are written); none: it's deleted. */
  text?: string;
  /**
   * A file saved again once the run this change starts runs a test (an edit during a run): Vitest
   * lets that run finish, then runs again with it. `expect` is then the later run's.
   */
  whileItRuns?: { file: string; text: string };
  /** What the run it starts is checked for, in order: one or more. */
  expect: Check[];
}

export interface Case {
  /** Its scenario's name (two cases of a topic never alike). */
  name: string;
  /**
   * The project's files, by path from its root (`features/…`, its support code): each text from
   * the line after its backtick (`testCase` drops that first newline); a text per mode (`byMode`).
   */
  files: Record<string, FileText>;
  /**
   * Files written only once its Vitest is running (a user's new file, as a watcher sees it): their
   * tags never read as the project was set up.
   */
  added?: Record<string, string>;
  /** The modes it runs in. Default: its topic's (`Meta`'s `modes`), else `defaultModes`. */
  modes?: readonly Mode[];
  /** Its named config. Default: the base one (the mode's kept Vitest). */
  config?: Config;
  /**
   * Vitest's command line, as a user types it (`vitest run features/cart.feature:5`, `vitest list
   * -t Adding`): its filters, `-t`, `--staticParse`; any other option is a config's. Default:
   * `vitest run`. A `watch` case's: `vitest` and its filters only (`vitest features/cart.feature`),
   * kept for every rerun.
   */
  command?: string;
  /** What its run is checked for, in order (`./expect/`): one or more. */
  expect: Check[];
  /**
   * Vitest in watch mode (no `command`): `expect` its first run's checks, then each change, in
   * order, with its own run's.
   */
  watch?: Change[];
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
  /** The modes its cases run in (a case's own `modes` a choice among them). Default: `defaultModes`. */
  modes?: readonly Mode[];
}

/** A topic: its folder's name, its `_meta.ts`, its cases in their files' order. */
export interface Topic {
  name: string;
  description: string;
  modes?: readonly Mode[];
  cases: Case[];
}

/** A camelCase name (a topic's, a config's, a case file's: a generated feature file's). */
export const camelCase = /^[a-z][a-zA-Z0-9]*$/;

/** A named config (its name the one it's exported as: camelCase). */
/**
 * Files as written in a case (each text starting on the line after its backtick, so it reads as
 * the file does): their first newlines dropped, each ending with one newline.
 */
/** A file's text as written in a case: its first newlines dropped, ending with one newline. */
const trimmed = (text: string) => `${text.replace(/^\n+/, "").trimEnd()}\n`;

const filesOf = <T extends FileText>(files: Record<string, T>) =>
  Object.fromEntries(
    Object.entries(files).map(([file, text]) => [
      file,
      typeof text === "string"
        ? trimmed(text)
        : byMode({
            node: trimmed(text.byMode.node),
            browser: trimmed(text.byMode.browser),
          }),
    ]),
  ) as Record<string, T>;

export const config = (name: string, definition: Omit<Config, "name">) => {
  if (!camelCase.test(name)) {
    throw new Error(`the config name "${name}" isn't camelCase`);
  }
  if (
    definition.configFile !== undefined &&
    definition.files?.[definition.configFile] === undefined
  ) {
    throw new Error(
      `the config "${name}"'s config file ${definition.configFile} isn't one of its files`,
    );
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
export const testCase = (definition: Case) => {
  if (
    definition.watch &&
    definition.command !== undefined &&
    !/^vitest(\s+[^\s-][^\s]*)*$/.test(definition.command.trim())
  ) {
    throw new Error(
      `the case "${definition.name}" watches: its command is \`vitest\` and its filters only ("${definition.command}")`,
    );
  }
  return {
    ...definition,
    files: filesOf(definition.files),
    ...(definition.added && { added: filesOf(definition.added) }),
    ...(definition.watch && {
      watch: definition.watch.map((change) => ({
        ...change,
        ...(change.text !== undefined && {
          text: filesOf({ [change.file]: change.text })[change.file],
        }),
        ...(change.whileItRuns && {
          whileItRuns: {
            file: change.whileItRuns.file,
            text: filesOf({
              [change.whileItRuns.file]: change.whileItRuns.text,
            })[change.whileItRuns.file] as string,
          },
        }),
      })),
    }),
  };
};
