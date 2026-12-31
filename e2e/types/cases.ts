// The types of the e2e cases (`../cases/`): a case, its files, config, checks and changes, its topic,
// the modes it runs in. Their functions: `../utils/cases.ts`. Types only.
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import type { Plugin } from "vitest/config";
import type { TestUserConfig } from "vitest/node";

/**
 * The modes a case runs in (each a generated feature file's folder): node mode, browser mode in
 * each of Playwright's engines (`browser` Chromium's), Storybook's story tests (`@lotun/storybook-cucumber`
 * with Storybook's Vitest addon) in each (`storybook` Chromium's), and Storybook's preview, no
 * Vitest, each story read as Chromium plays it (`../features/support/storybookPreview.ts`): built
 * (`storybook-ui-build`: `storybook build`) and served (`storybook-ui-dev`: `storybook dev`, one server
 * kept per worker, `../features/support/storybookDev.ts`; stories run from its UI, `StoryRun`, are
 * run by the Vitest Storybook starts itself).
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

/** A Playwright engine. */
export type Engine = "chromium" | "firefox" | "webkit";

/** Where a mode's tests run: Vitest's worker or a page. */
export type Host = "node" | "browser";

/**
 * A file's text by mode: `node`'s and `browser`'s, and each Storybook mode's it runs in
 * (`storybook` the story tests', `storybook-ui-build`, `storybook-ui-dev`), written out: none is taken
 * from another.
 */
export type TextsByMode = Record<Host, string> &
  Partial<
    Record<"storybook" | "storybook-ui-build" | "storybook-ui-dev", string>
  >;

/**
 * A file's text in each mode (`byMode`): what only some can run (Node's file system, Vitest's
 * commands in the page, Storybook's own packages), the same file of each mode's project.
 */
export interface ModeTexts {
  byMode: TextsByMode;
}

/** A case's file: its text, or its text in each mode (`byMode`). */
export type FileText = string | ModeTexts;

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
   * Whether a Storybook project's stories files are test files too, as in a user's project. Default:
   * they aren't, a case's checks its features' tests alone.
   */
  storiesTested?: boolean;
  /** Environment variables of `storybook build`'s own process, over the harness's. */
  buildEnv?: Record<string, string>;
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
 * failed `storybook build`'s output (`build`), `storybook dev`'s index that fails (`index`), what
 * Storybook's UI shows of a run started there (`run`), or what
 * any host leaves (`any`: a project's file, a skip). A group takes only the checks of what its modes have (`expect.vitest`, `expect.storybook`).
 */
export type Reads = "vitest" | "storybook" | "build" | "index" | "run" | "any";

/**
 * Something a case's run is checked for (`../utils/expect/`: `expect.tests`, `expect.stories`, …): a step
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

/**
 * Stories run from Storybook's UI (a `watch` case's, between its saves; `storybook dev`'s alone), and
 * what that run is checked for (`expect.storybook.ui.run(…)`).
 */
export interface StoryRun {
  /** The stories' ids (one story; a component's or a folder's, each of its own), or every story. */
  run: readonly [string, ...string[]] | "all";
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
   * What its run is checked for, in order, in groups (`../utils/expect/`'s `expect.vitest(…)`,
   * `expect.storybook.ui(…)`, …): one check or more for each mode it runs in, or a skip.
   */
  expect: Group[];
  /**
   * Vitest in watch mode (no `command`): `expect` its first run's checks, then each change, in
   * order, with its own run's. `storybook dev`'s: each change's stories, and runs from its UI
   * (`StoryRun`) among them.
   */
  watch?: (Change | StoryRun)[];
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
