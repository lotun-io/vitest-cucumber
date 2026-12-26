// What the e2e cases are written with (their types: `../types/cases.ts`): `config` (a named config:
// whatever needs a Vitest of its own, `../cases/configs.ts`), `meta` (a topic's `_meta.ts`: its
// description) and `testCase` (a case file's default export: its name, its project, its checks,
// `expect`, from `./expect/`); and the modes a case runs in, what each is.
// Plain data: the generator (`./generate.ts`, the topics read by `./topics.ts`) writes them as
// feature files, whose steps (`../features/support/extensions/`) run them on the harness
// (`../features/support/harness.ts`).
import type {
  Case,
  Change,
  Config,
  Engine,
  FileText,
  Host,
  Meta,
  Mode,
  ModeTexts,
  TextsByMode,
} from "../types/cases.ts";

/** Every mode, in the generated folders' order. */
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

/** Where a mode's tests run. */
export const hostOf = (mode: Mode): Host =>
  mode === "node" ? "node" : "browser";

/** Whether a case in `mode` runs Vitest (else Storybook's own: `storybook build`, `storybook dev`). */
export const runsVitest = (mode: Mode) => !storybookUIModes.includes(mode);

/** The modes Vitest runs: node mode's, browser mode's, story tests' (`expect.vitest`). */
export const vitestModes: readonly Mode[] = modes.filter(runsVitest);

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

/** Whether a `watch` case's step is a run from Storybook's UI, not a file's change. */
export const isStoryRun = <T extends object>(
  step: T,
): step is Extract<T, { run: unknown }> => "run" in step;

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

/** A change, its texts as a case's files'. */
const changeOf = (change: Change): Change => ({
  ...change,
  ...(change.text !== undefined && { text: trimmed(change.text) }),
  ...(change.whileItRuns && {
    whileItRuns: {
      file: change.whileItRuns.file,
      text: trimmed(change.whileItRuns.text),
    },
  }),
});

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
      watch: definition.watch.map((step) =>
        isStoryRun(step) ? step : changeOf(step),
      ),
    }),
  };
};
