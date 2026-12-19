// The e2e cases' types and their functions: `config` (a named config: whatever needs a Vitest of
// its own, `../cases/configs.ts`), `meta` (a topic's `_meta.ts`: its description) and `testCase` (a
// case file's default export: its name, its project, its checks, `expect`, from `./expect/`).
// Plain data: the generator (`./generate.ts`, the topics read by `./topics.ts`) writes them as
// feature files, whose steps (`../features/support/steps/`) run them on the harness (`../features/support/harness.ts`).
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import type { Plugin } from "vitest/config";
import type { TestUserConfig } from "vitest/node";

/**
 * The modes a case runs in (each a generated feature file's folder): node mode, browser mode in
 * each of Playwright's engines (`browser` Chromium's), Storybook's story tests (`@lotun/storybook-cucumber`
 * with Storybook's Vitest addon) in each (`storybook` Chromium's), and Storybook's preview, no
 * Vitest, each story read as Chromium plays it (`../features/support/storybookPreview.ts`): built
 * (`storybook-ui-build`: `storybook build`) and served (`storybook-ui-dev`: `storybook dev`, one server
 * kept per worker, `../features/support/storybookDev.ts`).
 */
export type Mode =
  | "node"
  | "browser"
  | "browser-firefox"
  | "browser-webkit"
  | "storybook"
  | "storybook-firefox"
  | "storybook-webkit"
  | "storybook-ui-build"
  | "storybook-ui-dev";
export const modes: readonly Mode[] = [
  "node",
  "browser",
  "browser-firefox",
  "browser-webkit",
  "storybook",
  "storybook-firefox",
  "storybook-webkit",
  "storybook-ui-build",
  "storybook-ui-dev",
];

/** The modes of Storybook's own UI: the preview built and served, no Vitest (`expect.storybook.ui`). */
export const storybookUIModes: readonly Mode[] = [
  "storybook-ui-build",
  "storybook-ui-dev",
];

/**
 * Whether `mode`'s project is a Storybook project Vitest runs (its story tests: `storybook`, each
 * engine's), not Storybook's own UI's (no Vitest).
 */
export const isStorybookVitestProject = (mode: Mode) =>
  mode.startsWith("storybook") && !storybookUIModes.includes(mode);

/** Whether `mode`'s project is a Storybook project (story tests', the preview's). */
export const isStorybookProject = (mode: Mode) => mode.startsWith("storybook");

/**
 * Whether a case of `modes` gets the default links in a Storybook mode: written for node or browser
 * mode too, its features name no stories (they run on the empty stories file's meta,
 * `packages/storybook-cucumber/src/core/stories/linksTransform.ts`); a Storybook-only case writes its
 * own.
 */
export const defaultLinksFor = (modes: readonly Mode[]) =>
  modes.some((mode) => !isStorybookProject(mode));

/** Where a mode's tests run: Vitest's worker or a page. */
export type Host = "node" | "browser";

export const hostOf = (mode: Mode): Host =>
  mode === "node" ? "node" : "browser";

/** Whether a case in `mode` runs Vitest (else Storybook's own: `storybook build`, `storybook dev`). */
export const runsVitest = (mode: Mode) => !storybookUIModes.includes(mode);

/** The modes Vitest runs: node mode's, browser mode's, story tests' (`expect.vitest`). */
export const vitestModes: readonly Mode[] = modes.filter(runsVitest);

/** A Playwright engine. */
export type Engine = "chromium" | "firefox" | "webkit";

/** A page mode's engine (browser mode's, story tests', the preview's). */
export const engineOf = (mode: Mode): Engine =>
  mode.endsWith("-firefox")
    ? "firefox"
    : mode.endsWith("-webkit")
      ? "webkit"
      : "chromium";

/** The Storybook modes a file may have a text of its own in (an engine's mode has its base mode's). */
const storybookTextModes = [
  "storybook",
  "storybook-ui-build",
  "storybook-ui-dev",
] as const;

/**
 * A file's text by mode: `node`'s and `browser`'s, and each Storybook mode's it runs in
 * (`storybook` the story tests', `storybook-ui-build`, `storybook-ui-dev`), written out: none is taken
 * from another.
 */
type TextsByMode = Record<Host, string> &
  Partial<Record<(typeof storybookTextModes)[number], string>>;

/**
 * A file's text in each mode (`byMode`): what only some can run (Node's file system, Vitest's
 * commands in the page, Storybook's own packages), the same file of each mode's project.
 */
export interface ModeTexts {
  byMode: TextsByMode;
}

/** A case's file: its text, or its text in each mode (`byMode`). */
export type FileText = string | ModeTexts;

/** A file's text in each mode. */
export const byMode = (texts: TextsByMode): ModeTexts => ({
  byMode: texts,
});

/** `mode` without its engine: `browser-firefox` is `browser`, `storybook-webkit` is `storybook`. */
const withoutEngine = (mode: Mode) =>
  mode.replace(/-(firefox|webkit)$/, "") as keyof TextsByMode;

/**
 * A file's text in `mode` (`what`: the file, for its error): the mode's own, an engine's mode its
 * base mode's. A mode it has no text for is refused: every mode a file runs in is written.
 */
export const textIn = (text: FileText, mode: Mode, what: string) => {
  if (typeof text === "string") {
    return text;
  }
  const own = text.byMode[withoutEngine(mode)];
  if (own === undefined) {
    throw new Error(
      `${what} has no text for ${mode} mode (its \`byMode\` has ${Object.keys(text.byMode).join(", ")})`,
    );
  }
  return own;
};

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
   * Storybook addons of the project's own (a Storybook project's `.storybook/main.ts`), after the
   * Vitest addon and the plugin's, by package name.
   */
  addons?: readonly string[];
  /**
   * Storybook's `stories` (a Storybook project's `.storybook/main.ts`), as written there (from
   * `.storybook/`), in place of the test files' globs (`vitest.include`, the base one's): an
   * entry's `titlePrefix`.
   */
  stories?: readonly (
    string | { directory: string; files?: string; titlePrefix?: string }
  )[];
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
 * What a check reads: what Vitest reports (`vitest`), what Storybook's UI shows (`storybook`), a
 * failed `storybook build`'s output (`build`), `storybook dev`'s index that fails (`index`), or what
 * any host leaves (`any`: a project's file, a skip). A group takes only the checks of what its modes have (`expect.vitest`, `expect.storybook`).
 */
export type Reads = "vitest" | "storybook" | "build" | "index" | "any";

/**
 * Something a case's run is checked for (`./expect/`: `expect.tests`, `expect.stories`, …): a step
 * of the generated scenario.
 */
export interface Check<R extends Reads = Reads> {
  /** Its step's text (its keyword the generator's), then its data's lines (a table, a doc string). */
  step: string[];
  /** What it reads. */
  reads: R;
  /** A skip's reason (`expect.skipped`): its mode has no scenario of the case, and it no step. */
  skipped?: string;
}

/**
 * Checks and the modes they run in, of a case's (`expect.vitest(…)`, `expect.storybook.ui(…)`,
 * `expect.storybook.ui.build(…)`, `expect.all(…)`): every check of a case in one.
 */
export interface Group {
  modes: readonly Mode[];
  checks: readonly Check[];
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
  /** What the run it starts is checked for, in order, in groups (`Group`): one or more. */
  expect: Group[];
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
  /** The modes it runs in, a choice among its topic's (`Meta`'s `modes`). Default: its topic's. */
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
  /**
   * What its run is checked for, in order, in groups (`./expect/`'s `expect.vitest(…)`,
   * `expect.storybook.ui(…)`, …): one check or more for each mode it runs in, or a skip.
   */
  expect: Group[];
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
  /**
   * The modes its cases run in (a case's own `modes` a choice among them), each topic's written out:
   * usually node and Chromium's (`["node", "browser"]`), the other engines' only where they differ
   * in what the plugin reads (a page's stacks: `errors`; `engines`).
   */
  modes: readonly Mode[];
}

/** A topic: its folder's name, its `_meta.ts`, its cases in their files' order. */
export interface Topic {
  name: string;
  description: string;
  modes: readonly Mode[];
  cases: Case[];
}

/** A camelCase name (a topic's, a config's, a case file's: a generated feature file's). */
export const camelCase = /^[a-z][a-zA-Z0-9]*$/;

/** A file's text as written in a case: its first newlines dropped, ending with one newline. */
const trimmed = (text: string) => `${text.replace(/^\n+/, "").trimEnd()}\n`;

/**
 * Files as written in a case (each text starting on the line after its backtick, so it reads as
 * the file does): their first newlines dropped, each ending with one newline.
 */
const filesOf = <T extends FileText>(files: Record<string, T>) =>
  Object.fromEntries(
    Object.entries(files).map(([file, text]) => [
      file,
      typeof text === "string"
        ? trimmed(text)
        : byMode({
            node: trimmed(text.byMode.node),
            browser: trimmed(text.byMode.browser),
            ...Object.fromEntries(
              storybookTextModes.flatMap((mode) => {
                const own = text.byMode[mode];
                return own === undefined ? [] : [[mode, trimmed(own)]];
              }),
            ),
          }),
    ]),
  ) as Record<string, T>;

/** A named config (its name the one it's exported as: camelCase). */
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

/** Vitest's own commands (5.1.2's): after `vitest`, such a word is its command, no filter. */
const vitestCommands = new Set([
  "bench",
  "dev",
  "doctor",
  "init",
  "list",
  "related",
  "run",
  "watch",
]);

/** Whether `command` is `vitest` and filters only: no option, none of Vitest's own commands. */
const isWatchCommand = (command: string) => {
  const [vitest, ...filters] = command.trim().split(/\s+/);
  return (
    vitest === "vitest" &&
    filters.every((filter) => !filter.startsWith("-")) &&
    !vitestCommands.has(filters[0] ?? "")
  );
};

/** A case (its file's default export). */
export const testCase = (definition: Case) => {
  if (
    definition.watch &&
    definition.command !== undefined &&
    !isWatchCommand(definition.command)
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
