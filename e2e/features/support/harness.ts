// Runs Vitest on an e2e case's project (`../../utils/cases.ts`, written by its steps, `../steps/`)
// nested, in this worker's process, and gives its results (each check, `../../utils/expect/`, reads
// them). At most one Vitest open in a worker: each feature file runs in a process of its own
// (`isolate`), so a Vitest is kept while a file's consecutive cases have its mode and config, and
// closed (its memory collected) when either changes or the file ends. Each has its folder, the
// worker's (`tmp/e2e/<worker>/<mode>/<config>/`, `VITEST_POOL_ID`: files run in parallel, one per
// worker at a time; the plugin linked in its `node_modules`): a case's files are written
// in, the previous case's removed, each change told to the kept Vitest as its watcher would
// (`invalidateFile`).
import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import { appendFileSync, existsSync } from "node:fs";
import { mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { inject } from "vitest";
import {
  type BrowserCommand,
  type CliOptions,
  createVitest,
  parseCLI,
  type TestModule,
  type Vitest,
} from "vitest/node";
import { sourcePattern } from "../../../vitest.utils.ts";
import type {} from "../../utils/browsers.ts";
import {
  type Config,
  engineOf,
  hostOf,
  type Mode,
  textIn,
} from "../../utils/cases.ts";

const repository = path.resolve(import.meta.dirname, "../../..");

/** This worker's folders (`tmp/e2e/<worker>/`): no other worker's file writes there meanwhile. */
const workerDir = path.join(
  repository,
  "tmp/e2e",
  process.env.VITEST_POOL_ID ?? "0",
);

/** The base config every case has, its own config's over it. */
export const base = {
  plugin: { import: ["features/support/**/*.ts", "features/steps/**/*.ts"] },
  vitest: { include: ["features/**/*.feature", "features/**/*.feature.md"] },
};

/**
 * The harness's browser command `appendLog`: `line` appended to the project's `log.txt` (a case's
 * log module in the page, `../../cases/logModule.ts`), as it comes.
 */
const appendLog: BrowserCommand<[line: string]> = ({ project }, line) => {
  appendFileSync(path.join(project.config.root, "log.txt"), `${line}\n`);
};

/**
 * Browser mode's options in `mode`: its engine, the run's own (`../../utils/browsers.ts`, connected
 * to), headless, no screenshot of a failure (its path in the output), the harness's command.
 */
const browserOptions = (mode: Mode) => ({
  enabled: true,
  headless: true,
  provider: playwright({
    connectOptions: { wsEndpoint: inject("browserEndpoints")[engineOf(mode)] },
  }),
  instances: [{ browser: engineOf(mode) }],
  screenshotFailures: false,
  commands: { appendLog },
});

/**
 * A nested Vitest's options in `mode`, in `dir` with `config` (over the base ones) and `options`
 * (the harness's own); browser mode's browser (`browserOptions`, the config's browser options over
 * it) unless its config file has its own. The plugin's modules are loaded by Node, as a user's install loads them from `node_modules`
 * (`sourcePattern`: the repository's `src/` is outside `node_modules`, Vitest would inline them;
 * the e2e project's own config has the same). While this repository's coverage collects its
 * subprocesses' (`NODE_V8_COVERAGE`, set as the worker's coverage starts), its workers write theirs
 * before Vitest stops them with SIGTERM (`../../utils/exitOnSigterm.ts`): without it, nothing of the
 * plugin's worker code is counted.
 *
 * A vm pool (`vmForks`, `vmThreads`) loads an external module itself, a `.ts` one without stripping
 * its types (a `SyntaxError`: the repository's only, a user's plugin is JavaScript): `src/` is left
 * to Vite there, and its workers write no coverage (`NODE_V8_COVERAGE` emptied in their `env`): an
 * inlined module's counts, read as Node's type stripping places them, land on other lines, and
 * merged with the other rows' they wiped those (`vmThreads`' threads run in this process and wrote
 * theirs as they ended: 88.6% statements on 2026-12-04, `errorAt` never counted).
 */
export const vitestOptions = (
  mode: Mode,
  dir: string,
  config: Config | undefined,
  options: CliOptions,
): CliOptions => {
  const { pool } = config?.vitest ?? {};
  const vmPool = typeof pool === "string" && pool.startsWith("vm");
  return {
    root: path.join(dir, config?.root ?? ""),
    // A config file of the project's own: its options, none of the base config's.
    config:
      config?.configFile === undefined
        ? false
        : path.join(dir, config.configFile),
    cache: false,
    ...options,
    ...(config?.configFile === undefined && base.vitest),
    ...config?.vitest,
    // The harness's browser, a config's own browser options over it (its instances, …).
    ...(config?.configFile === undefined &&
      hostOf(mode) === "browser" && {
        browser: { ...browserOptions(mode), ...config?.vitest?.browser },
      }),
    ...(vmPool && {
      env: { ...config?.vitest?.env, NODE_V8_COVERAGE: "" },
    }),
    server: {
      ...config?.vitest?.server,
      deps: {
        ...config?.vitest?.server?.deps,
        external: [
          ...(config?.vitest?.server?.deps?.external ?? []),
          ...(vmPool ? [] : [sourcePattern]),
        ],
      },
    },
    execArgv: [
      ...(config?.vitest?.execArgv ?? []),
      ...(process.env.NODE_V8_COVERAGE && !vmPool
        ? [
            "--import",
            pathToFileURL(path.join(repository, "e2e/utils/exitOnSigterm.ts"))
              .href,
          ]
        : []),
    ],
  };
};

/** The Vite plugins a Vitest gets: the plugin's (`cucumber()`) and the config's, none with a config file. */
export const pluginsOf = (config: Config | undefined) =>
  config?.configFile === undefined
    ? [
        cucumber({ ...base.plugin, ...config?.plugin }),
        ...(config?.plugins ?? []),
      ]
    : [];

/** A Vitest open for a mode and a config, in its folder, and what it printed. */
interface Open {
  key: string;
  dir: string;
  vitest: Vitest;
  output: () => string;
  clearOutput: () => void;
  /** The folder's own files (the config's, `package.json`): every other one is a case's. */
  ownFiles: Set<string>;
}

let open: Open | undefined;

/** Collects this process' garbage, if Node exposes `gc` (`--expose-gc`): a closed Vitest's memory. */
export const collectGarbage = () => {
  (globalThis as { gc?: () => void }).gc?.();
};

/** Closes the open Vitest, if any. */
export const closeVitest = async () => {
  const current = open;
  open = undefined;
  if (current) {
    await current.vitest.close();
    collectGarbage();
  }
};

/** A stream recording what's written to it. */
export const capture = () => {
  let text = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      text += String(chunk);
      callback();
    },
  });
  return { stream, text: () => text, clear: () => (text = "") };
};

/**
 * The folder of a mode's config, this worker's: the plugin linked as its `node_modules`' (a user's install), the
 * config's files and the first case's `files` written in (as a user's are when Vitest starts: the
 * plugin declares their tags as it sets the project up).
 */
export const folderOf = async (
  mode: Mode,
  config: Config | undefined,
  files: Record<string, string>,
  name = config?.name ?? "base",
) => {
  const dir = path.join(workerDir, mode, name);
  await rm(dir, { recursive: true, force: true });
  await mkdir(path.join(dir, "node_modules/@lotun"), { recursive: true });
  await symlink(
    repository,
    path.join(dir, "node_modules/@lotun/vitest-cucumber"),
    "dir",
  );
  await writeFile(path.join(dir, "package.json"), '{ "type": "module" }\n');
  for (const [file, content] of Object.entries({
    ...Object.fromEntries(
      Object.entries(config?.files ?? {}).map(([name, text]) => [
        name,
        textIn(text, mode),
      ]),
    ),
    ...files,
  })) {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), content);
  }
  return dir;
};

/** The Vitest for `mode` and `config`: the open one if it's theirs, else a new one (the open closed). */
const vitestFor = async (
  mode: Mode,
  config: Config | undefined,
  files: Record<string, string>,
) => {
  const key = `${mode}/${config?.name ?? "base"}`;
  if (open?.key === key) {
    return open;
  }
  await closeVitest();
  const dir = await folderOf(mode, config, files);
  const output = capture();
  let vitest: Vitest | undefined;
  try {
    vitest = await createVitest(
      vitestOptions(mode, dir, config, { watch: false }),
      { plugins: pluginsOf(config) },
      { stdout: output.stream, stderr: output.stream },
    );
    await vitest.standalone();
  } catch (error) {
    await vitest?.close();
    throw new StartFailed(error);
  }
  open = {
    key,
    dir,
    vitest,
    output: output.text,
    clearOutput: output.clear,
    ownFiles: new Set(
      ["package.json", ...Object.keys(config?.files ?? {})].map((file) =>
        path.join(dir, file),
      ),
    ),
  };
  return open;
};

/**
 * Vitest didn't start: what it threw, the plugin's error as it's made among them (a wrong option),
 * which a user's `vitest` prints as its "Startup Error" (its stack Vite's config loading's, not
 * checked). Its message: the error's, without colors.
 */
export class StartFailed extends Error {
  constructor(error: unknown) {
    super(
      stripVTControlCharacters(
        error instanceof Error ? error.message : String(error),
      ),
      { cause: error },
    );
  }
}

/** A file of the open Vitest's folder changed: as its watcher would tell it. */
const changed = ({ vitest }: Open, file: string) => {
  vitest.invalidateFile(file);
  vitest.logger.clearHighlightCache(file);
};

/** Writes a case's files into the open folder, the previous case's removed first. */
const writeCase = async (current: Open, files: Record<string, string>) => {
  // Whatever the last case wrote, and what its run wrote (a log, …), but the folder's own.
  const entries = await readdir(current.dir, {
    recursive: true,
    withFileTypes: true,
  });
  for (const entry of entries) {
    const file = path.join(entry.parentPath, entry.name);
    if (
      entry.isFile() &&
      !current.ownFiles.has(file) &&
      !path.relative(current.dir, file).startsWith("node_modules")
    ) {
      await rm(file, { force: true });
      changed(current, file);
    }
  }
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(current.dir, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
    changed(current, file);
  }
};

/** A test's result. */
export interface TestResult {
  state: string;
  /** Its errors' messages, without colors. */
  errors: string[];
  /** Its line in its file (the plugin's: a scenario's, an example's). */
  line: number | undefined;
  tags: readonly string[];
  /** A skipped test's note (`ctx.skip(note)`), if it has one. */
  note: string | undefined;
}

/** A test file's result: its own errors (one that couldn't run: a parse error, …). */
export interface FileResult {
  state: string;
  /** Its errors' messages, without colors. */
  errors: string[];
}

/** An error's message, without colors. */
const messageOf = ({ message }: { message: string }) =>
  stripVTControlCharacters(message);

/** The results of `modules` (this run's): each test's by its full name, each file's by its path. */
export const resultsOf = (modules: readonly TestModule[]) => {
  const tests = new Map<string, TestResult>();
  const files = new Map<string, FileResult>();
  for (const module of modules) {
    files.set(module.relativeModuleId.replaceAll("\\", "/"), {
      state: module.state(),
      errors: module.errors().map(messageOf),
    });
    for (const test of module.children.allTests()) {
      const result = test.result();
      tests.set(test.fullName, {
        state: result.state,
        errors: (result.errors ?? []).map(messageOf),
        line: test.location?.line,
        tags: test.tags,
        note: result.state === "skipped" ? result.note : undefined,
      });
    }
  }
  return { tests, files };
};

/** What a project's run gives: its tests' and files' results, what Vitest printed (no colors). */
export interface Run {
  /** The project's folder (what the run wrote: `../../utils/expect/written.ts`). */
  dir: string;
  tests: Map<string, TestResult>;
  files: Map<string, FileResult>;
  output: string;
}

/** A command's filter as the project's: a path from its root made absolute (`file:line` too). */
export const filterIn = (dir: string, filter: string) => {
  const [, file = filter, line = ""] = /^(.*?)(:\d+)?$/.exec(filter) ?? [];
  return existsSync(path.join(dir, file))
    ? `${path.join(dir, file)}${line}`
    : filter;
};

/** Options a kept Vitest applies per run (any other is a config's: a Vitest of its own). */
const perRun = new Set([
  "--",
  "color",
  "run",
  "t",
  "testNamePattern",
  "staticParse",
]);

/**
 * Runs Vitest in `mode` with `config` (none: the base one) on a project of `files` (by path from
 * its root; `added` written once Vitest is running), as `command` (Vitest's command line: `vitest run` by default; `vitest list` lists the
 * tests; its filters, `file:line` among them, and a run's `-t` per run, `--staticParse` for a
 * list; a list's `-t` is a config's). Throws `StartFailed` if Vitest doesn't start.
 */
export const runVitest = async ({
  mode,
  config,
  files,
  added = {},
  command = "vitest run",
}: {
  mode: Mode;
  config: Config | undefined;
  files: Record<string, string>;
  added?: Record<string, string>;
  command?: string;
}): Promise<Run> => {
  const { filter, options } = parseCLI(command);
  const others = Object.keys(options).filter((option) => !perRun.has(option));
  if (others.length > 0) {
    throw new Error(
      `"${command}" has options a kept Vitest can't take per run (${others.join(", ")}): give them a named config (e2e/cases/configs.ts)`,
    );
  }
  const list = command.trim().split(/\s+/)[1] === "list";
  // Vitest's static parse reads the project's resolved pattern, never the one set per run.
  if (list && options.testNamePattern !== undefined) {
    throw new Error(
      `"${command}": a list's -t is a start option (Vitest's static parse reads the resolved config's): give it a named config (e2e/cases/configs.ts, \`testNamePattern\`)`,
    );
  }
  const current = await vitestFor(mode, config, files);
  await writeCase(current, { ...files, ...added });
  current.clearOutput();
  const exitCode = process.exitCode;
  const { vitest } = current;
  const filters = filter.map((each) => filterIn(current.dir, each));
  try {
    vitest.clearSpecificationsCache();
    if (options.testNamePattern !== undefined) {
      vitest.setGlobalTestNamePattern(String(options.testNamePattern));
    }
    const specifications = await vitest.getRelevantTestSpecifications(filters);
    const { testModules } = list
      ? await vitest.collect(filters, {
          staticParse: options.staticParse as boolean | undefined,
        })
      : await vitest.runTestSpecifications(specifications);
    return {
      dir: current.dir,
      // A kept Vitest's results hold every file it ever ran or collected: this run's only.
      ...resultsOf(
        testModules.filter(({ moduleId }) =>
          specifications.some(
            (specification) => specification.moduleId === moduleId,
          ),
        ),
      ),
      output: stripVTControlCharacters(current.output()),
    };
  } finally {
    // Only the run's own: a config's pattern stays.
    if (options.testNamePattern !== undefined) {
      vitest.resetGlobalTestNamePattern();
    }
    // A nested run's failures set this process's exit code: the e2e test's own result decides.
    process.exitCode = exitCode;
  }
};
