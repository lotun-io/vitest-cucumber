// The e2e suite's feature files, generated from the cases (`../cases/`), readable as any feature
// file, in `../features/`: per mode, a file per topic with its cases on the base config
// (`<mode>/<topic>.feature`), a
// file per named config with every topic's cases on it (`<mode>/config/<config>.feature`, each
// scenario named `<topic>: <case>`), a scenario per case (a Scenario Outline for one with
// `examples`, a row each): its files (`Given the file "…":`; a file every scenario of a feature of
// two or more has, the same, in its Background), the run (`When I run Vitest in <mode> mode`, `When I run "<command>" in <mode> mode`;
// the `storybook-ui-build` mode's `When I build its Storybook`, the `storybook-ui-dev` mode's `When I start
// its Storybook dev server`;
// a `watch` case's `When I start Vitest in watch mode in <mode> mode` (`When I start "<command>" in
// watch mode in <mode> mode` with its filters), then each change, `When I
// save the file "…":` or `When I delete the file "…"`, with its own checks; `storybook dev`'s runs
// from its UI too, `When I run these stories from Storybook's UI:`) and its checks
// (`Then …`, `And …`: `./expect/`), the steps (`../features/support/extensions/`) doing each. A case a
// mode can't check (`expect.skipped`) isn't written in that mode, and a file left without a
// scenario isn't written either. Printed by
// Cucumber's formatter, as `pnpm lint:prettier` checks them. Committed; `pnpm e2e:generate` writes
// them (stale ones removed), and a unit test fails while one isn't what this writes
// (`./__tests__/generate.test.ts`).
import {
  AstBuilder,
  GherkinClassicTokenMatcher,
  Parser,
} from "@cucumber/gherkin";
import { pretty } from "@cucumber/gherkin-utils";
import { IdGenerator } from "@cucumber/messages";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isFeatureFile } from "../../packages/vitest-cucumber/src/core/utils/featureFile.ts";
import { slash } from "../../packages/vitest-cucumber/src/utils/slash.ts";
import * as configs from "../cases/configs.ts";
import type {
  Case,
  Change,
  Check,
  Config,
  Group,
  Mode,
  StoryRun,
  Topic,
} from "../types/cases.ts";
import { isStoryRun, modes, runsVitest, textIn } from "./cases.ts";
import { docString, quoted, row } from "./gherkin.ts";
import { loadTopics } from "./topics.ts";

/** `e2e/features/`: the generated files' paths are relative to it (each mode's folder there). */
const root = path.join(path.dirname(import.meta.dirname), "features");

/** A case in a mode: its files' texts the mode's, its checks the mode's (its groups' for it). */
type ModeCase = Omit<Case, "files" | "added" | "expect" | "watch"> & {
  files: Record<string, string>;
  added?: Record<string, string>;
  expect: readonly Check[];
  watch?: (InMode<Change> | InMode<StoryRun>)[];
};

/** A `watch` case's step in a mode: its checks the mode's. */
type InMode<T> = Omit<T, "expect"> & { expect: readonly Check[] };

/** The texts a `watch` case's steps save. */
const savedTexts = (
  watch: readonly (
    Pick<Change, "text" | "whileItRuns"> | { run: unknown }
  )[] = [],
) =>
  watch.flatMap((step) =>
    "run" in step ? [] : [step.text ?? "", step.whileItRuns?.text ?? ""],
  );

/**
 * The checks of `groups` in `mode`, in order (`what`: whose, for its errors): one or more, a skip
 * alone, one stories check at most (each lists every story).
 */
const checksIn = (groups: readonly Group[], mode: Mode, what: string) => {
  const checks = groups
    .filter(({ modes: own }) => own.includes(mode))
    .flatMap(({ checks: own }) => own);
  if (checks.length === 0) {
    throw new Error(
      `${what} checks nothing in ${mode} mode (no group of its has it: \`expect.skipped\` if it can't be checked there)`,
    );
  }
  if (checks.some(({ skipped }) => skipped) && checks.length > 1) {
    throw new Error(
      `${what} is skipped in ${mode} mode and checked there too: a skip alone`,
    );
  }
  if (
    checks.filter(({ step: [text] }) => text === "its stories show:").length > 1
  ) {
    throw new Error(
      `${what} checks its stories twice in ${mode} mode (each check lists every story)`,
    );
  }
  return checks;
};

/** Whether `testCase` (in a mode) is skipped there (its only check a skip): no scenario of its. */
const isSkipped = (testCase: ModeCase) =>
  testCase.expect.some(({ skipped }) => skipped !== undefined);

/** `testCase` in `mode`: each file's text the mode's, its checks the mode's. */
const caseIn = (testCase: Case, mode: Mode): ModeCase => {
  const what = `the case "${testCase.name}"`;
  const textsIn = (files: Case["files"]) =>
    Object.fromEntries(
      Object.entries(files).map(([file, text]) => [
        file,
        textIn(text, mode, `${what}'s ${file}`),
      ]),
    );
  // Its config's files, which the harness writes (`projectFilesOf`): a text for this mode each.
  for (const [file, text] of Object.entries(testCase.config?.files ?? {})) {
    textIn(text, mode, `${what}'s config's ${file}`);
  }
  const { watch, ...rest } = testCase;
  return {
    ...rest,
    files: textsIn(testCase.files),
    ...(testCase.added && { added: textsIn(testCase.added) }),
    expect: checksIn(testCase.expect, mode, what),
    ...(watch && {
      watch: watch.map((change) => ({
        ...change,
        expect: checksIn(
          change.expect,
          mode,
          isStoryRun(change)
            ? `${what}'s run from Storybook's UI`
            : `${what}'s change of ${change.file}`,
        ),
      })),
    }),
  };
};

/** A scenario to write: its name, its case in its feature file's mode. */
interface Scenario {
  name: string;
  testCase: ModeCase;
}

/** A camelCase name as a title: `supportCode`, `Support code`. */
const titleOf = (name: string) =>
  name
    .replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)
    .replace(/^./, (letter) => letter.toUpperCase());

/** A doc string's media type, by its file's extension. */
const mediaTypeOf = (file: string) =>
  file.endsWith(".feature")
    ? "gherkin"
    : file.endsWith(".md")
      ? "markdown"
      : (/\.(ts|js|mts|mjs|cts|cjs|json|tsx|jsx)$/.exec(file)?.[1] ?? "");

/** A file as a step: its text a doc string. */
const fileStep = (keyword: string, file: string, content: string) => [
  `${keyword} the file ${quoted(file)}:`,
  ...docString(content, mediaTypeOf(file)),
];

/** Files every scenario has, the same, if there are two or more: the Background's. */
const sharedFiles = (scenarios: readonly Scenario[]) => {
  const [first, ...rest] = scenarios;
  if (!first || rest.length === 0) {
    return [];
  }
  return Object.entries(first.testCase.files).filter(([file, content]) =>
    rest.every(({ testCase }) => testCase.files[file] === content),
  );
};

/** Checks as steps: `Then` the first, `And` the others. */
const checkSteps = (checks: readonly Check[]) =>
  checks.flatMap(({ step: [text, ...data] }, index) => [
    `${index === 0 ? "Then" : "And"} ${text ?? ""}`,
    ...data,
  ]);

/** A change as steps: the file saved or deleted. */
const changeSteps = ({ file, text, whileItRuns }: InMode<Change>) =>
  text === undefined
    ? [`When I delete the file ${quoted(file)}`]
    : whileItRuns
      ? [
          `When I save the file ${quoted(file)}, its run not waited for:`,
          ...docString(text, mediaTypeOf(file)),
          `And I save the file ${quoted(whileItRuns.file)} while that run runs:`,
          ...docString(whileItRuns.text, mediaTypeOf(whileItRuns.file)),
        ]
      : [
          `When I save the file ${quoted(file)}:`,
          ...docString(text, mediaTypeOf(file)),
        ];

/** A run from Storybook's UI as a step: its stories' ids, a row each. */
const storyRunStep = ({ run }: InMode<StoryRun>) =>
  run === "all"
    ? ["When I run every story from Storybook's UI"]
    : [
        "When I run these stories from Storybook's UI:",
        ...run.map((id) => row([id])),
      ];

/** A scenario's steps after the Background's (`shared` files it has there). */
const scenarioSteps = (
  { testCase }: Scenario,
  mode: Mode,
  shared: ReadonlySet<string>,
) => {
  const files = Object.entries(testCase.files).filter(
    ([file]) => !shared.has(file),
  );
  const added = Object.entries(testCase.added ?? {});
  if (
    !runsVitest(mode) &&
    (testCase.command !== undefined ||
      added.length > 0 ||
      (testCase.watch && mode !== "storybook-ui-dev") ||
      testCase.watch?.some((step) => !isStoryRun(step) && step.whileItRuns))
  ) {
    throw new Error(
      `the case "${testCase.name}" runs in ${mode} mode (Storybook's own, no Vitest): no command, no file added, no watching but \`storybook dev\`'s, no change during a run`,
    );
  }
  if (mode !== "storybook-ui-dev" && testCase.watch?.some(isStoryRun)) {
    throw new Error(
      `the case "${testCase.name}" runs stories from Storybook's UI in ${mode} mode: \`storybook-ui-dev\`'s alone`,
    );
  }
  return [
    ...files.flatMap(([file, content], index) =>
      fileStep(index === 0 ? "Given" : "And", file, content),
    ),
    ...added.flatMap(([file, content], index) => [
      `${index === 0 && files.length === 0 ? "Given" : "And"} the file ${quoted(file)}, added once Vitest is running:`,
      ...docString(content, mediaTypeOf(file)),
    ]),
    mode === "storybook-ui-build"
      ? "When I build its Storybook"
      : mode === "storybook-ui-dev"
        ? "When I start its Storybook dev server"
        : testCase.watch
          ? testCase.command === undefined
            ? `When I start Vitest in watch mode in ${mode} mode`
            : `When I start ${quoted(testCase.command)} in watch mode in ${mode} mode`
          : testCase.command === undefined
            ? `When I run Vitest in ${mode} mode`
            : `When I run ${quoted(testCase.command)} in ${mode} mode`,
    ...checkSteps(testCase.expect),
    ...(testCase.watch ?? []).flatMap((step) => [
      ...(isStoryRun(step) ? storyRunStep(step) : changeSteps(step)),
      ...checkSteps(step.expect),
    ]),
  ];
};

/** A `<…>` in Gherkin: an outline's placeholder. */
const placeholders = /<([^<>\n]+)>/g;

/** The text of `testCase` in every mode: its name, its files' texts, its checks' steps. */
const caseText = (testCase: Case) =>
  [
    testCase.name,
    ...[
      ...Object.values(testCase.files),
      ...Object.values(testCase.added ?? {}),
    ].flatMap((text) =>
      typeof text === "string"
        ? [text]
        : Object.values(text.byMode).filter((each) => each !== undefined),
    ),
    ...[
      ...testCase.expect,
      ...(testCase.watch ?? []).flatMap(({ expect }) => expect),
    ].flatMap(({ checks }) => checks.flatMap(({ step }) => step)),
    ...savedTexts(testCase.watch),
  ].join("\n");

/** Checks that each of an outline case's columns is used in some mode (its name, its files, `expect`). */
const checkColumns = (testCase: Case) => {
  const used = caseText(testCase);
  for (const column of Object.keys(testCase.examples?.[0] ?? {})) {
    if (!used.includes(`<${column}>`)) {
      throw new Error(
        `the case "${testCase.name}" never uses its column <${column}>`,
      );
    }
  }
};

/**
 * An outline case's Examples in its mode (none without `examples`), checked: every row the same
 * columns, no `<…>` in its project's feature files but a column's (Gherkin would fill in its own
 * outline's too). Its columns the ones the mode's scenario uses (another mode's own left out: a
 * story's status).
 */
const examplesOf = ({ name, testCase }: Scenario) => {
  const { examples } = testCase;
  if (!examples) {
    return [];
  }
  const [first] = examples;
  if (!first) {
    throw new Error(`the case "${name}" has no examples`);
  }
  const columns = Object.keys(first);
  for (const row of examples) {
    if (Object.keys(row).join("|") !== columns.join("|")) {
      throw new Error(
        `the case "${name}"'s examples have other columns than ${columns.join(", ")}`,
      );
    }
  }
  const used = [
    name,
    ...Object.values(testCase.files),
    ...Object.values(testCase.added ?? {}),
    ...testCase.expect.flatMap(({ step }) => step),
    ...savedTexts(testCase.watch),
    ...(testCase.watch ?? []).flatMap(({ expect }) =>
      expect.flatMap(({ step }) => step),
    ),
  ].join("\n");
  const shown = columns.filter((column) => used.includes(`<${column}>`));
  for (const [file, content] of Object.entries({
    ...testCase.files,
    ...testCase.added,
  })) {
    if (!isFeatureFile(file)) {
      continue;
    }
    for (const [placeholder, column = ""] of content.matchAll(placeholders)) {
      if (!columns.includes(column)) {
        throw new Error(
          `the outline case "${name}"'s ${file} has ${placeholder}, not a column of its examples (an outline of its own would be filled in too)`,
        );
      }
    }
  }
  return [
    "Examples:",
    row(shown),
    ...examples.map((example) =>
      row(shown.map((column) => example[column] ?? "")),
    ),
  ];
};

/** What Vitest reads a test file's environment from (`detectCodeBlock`), anywhere in its text. */
const environmentComment = /@(?:vitest|jest)-environment\s/;

/** Cucumber's formatter's text of `text` (a feature file's). */
const formatted = (text: string) =>
  pretty(
    new Parser(
      new AstBuilder(IdGenerator.incrementing()),
      new GherkinClassicTokenMatcher(),
    ).parse(text),
  );

/** A feature file: its source, title, description, config, scenarios. */
const featureFile = ({
  source,
  title,
  description,
  config,
  mode,
  scenarios,
}: {
  source: string;
  title: string;
  description?: string;
  config?: string;
  mode: Mode;
  scenarios: readonly Scenario[];
}) => {
  const shared = sharedFiles(scenarios);
  const background = [
    ...(config === undefined ? [] : [`Given the config "${config}"`]),
    ...shared.flatMap(([file, content], index) =>
      fileStep(
        index === 0 && config === undefined ? "Given" : "And",
        file,
        content,
      ),
    ),
  ];
  const sharedNames = new Set(shared.map(([file]) => file));
  const body = [
    `Feature: ${title}`,
    ...(description === undefined
      ? []
      : description.split("\n").map((line) => `  ${line}`)),
    ...(background.length > 0 ? ["Background:", ...background] : []),
    ...scenarios.flatMap((scenario) => [
      `${scenario.testCase.examples ? "Scenario Outline" : "Scenario"}: ${scenario.name}`,
      ...scenarioSteps(scenario, mode, sharedNames),
      ...examplesOf(scenario),
    ]),
  ].join("\n");
  return formatted(
    [
      `# Generated by \`pnpm e2e:generate\` from ${source}: don't edit it.`,
      // Vitest takes a test file's environment from the first `@vitest-environment <name>` in its
      // text, wherever it is: a case's feature file quoting one would be this file's own.
      ...(environmentComment.test(body)
        ? [
            "# @vitest-environment node (this file's own: its cases quote others)",
          ]
        : []),
      body,
    ].join("\n"),
  );
};

/**
 * The feature files of `topics`, each one's text by its path from `e2e/features/`, checked as they're
 * written (`configs`: the named configs, by the name each is exported as).
 */
export const featureFilesOf = (
  topics: readonly Topic[],
  configs: Readonly<Record<string, Config>>,
) => {
  for (const [exported, config] of Object.entries(configs)) {
    if (config.name !== exported) {
      throw new Error(
        `the config exported as ${exported} is named "${config.name}": name it as it's exported`,
      );
    }
  }
  const files = new Map<string, string>();
  for (const mode of modes) {
    const byConfig = new Map<string, Scenario[]>();
    for (const {
      name: topic,
      description,
      modes: topicModes,
      cases,
    } of topics) {
      const base: Scenario[] = [];
      for (const definition of cases) {
        const { name } = definition;
        if (definition.expect.length === 0) {
          throw new Error(`the case "${name}" of ${topic} checks nothing`);
        }
        const ofTopic = topicModes;
        if (definition.modes?.some((each) => !ofTopic.includes(each))) {
          throw new Error(
            `the case "${name}" of ${topic} runs in a mode its topic doesn't (${ofTopic.join(", ")})`,
          );
        }
        checkColumns(definition);
        const caseModes = definition.modes ?? ofTopic;
        for (const { modes: own, checks } of [
          ...definition.expect,
          ...(definition.watch ?? []).flatMap(({ expect }) => expect),
        ]) {
          if (!own.some((each) => caseModes.includes(each))) {
            throw new Error(
              `the case "${name}" of ${topic} has a group for ${own.join(", ")}, where it doesn't run (${checks[0]?.step[0] ?? "no check"})`,
            );
          }
        }
        if (!caseModes.includes(mode)) {
          continue;
        }
        const testCase = caseIn(definition, mode);
        // Checked as any other (its texts, its checks), then left out: nothing of it runs here.
        if (isSkipped(testCase)) {
          continue;
        }
        if (testCase.config) {
          const scenarios = byConfig.get(testCase.config.name) ?? [];
          scenarios.push({ name: `${topic}: ${name}`, testCase });
          byConfig.set(testCase.config.name, scenarios);
        } else {
          base.push({ name, testCase });
        }
      }
      if (base.length > 0) {
        files.set(
          `${mode}/${topic}.feature`,
          featureFile({
            source: `e2e/cases/${topic}/`,
            title: titleOf(topic),
            description,
            mode,
            scenarios: base,
          }),
        );
      }
    }
    for (const [config, scenarios] of byConfig) {
      files.set(
        `${mode}/config/${config}.feature`,
        featureFile({
          source: "e2e/cases/",
          title: `The ${config} config`,
          config,
          mode,
          scenarios,
        }),
      );
    }
  }
  return files;
};

/** Every generated feature file's text (the cases', `../cases/`), by its path from `e2e/features/`. */
export const generatedFiles = async () =>
  featureFilesOf(await loadTopics(), configs);

/** The generated feature files on disk now, by path from `e2e/features/`. */
export const writtenFiles = async () => {
  const files: string[] = [];
  for (const mode of modes) {
    const entries = await readdir(path.join(root, mode), {
      recursive: true,
    }).catch(() => []);
    files.push(
      ...entries
        .filter((entry) => entry.endsWith(".feature"))
        .map((entry) => `${mode}/${slash(entry)}`),
    );
  }
  return files.sort();
};

// Run as a script (`node e2e/utils/generate.ts`), not imported (the unit test).
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await generatedFiles();
  for (const file of await writtenFiles()) {
    if (!files.has(file)) {
      await rm(path.join(root, file));
    }
  }
  for (const [file, content] of files) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  }
  console.log(`${String(files.size)} feature files written`);
}
