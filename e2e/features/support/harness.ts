// Runs Vitest on an e2e case's project (`../../utils/cases.ts`, written by its steps, `./extensions/`)
// nested, in this worker's process, and gives its results (each check, `../../utils/expect/`, reads
// them). At most one Vitest open in a worker: each feature file runs in a process of its own
// (`isolate`), so a Vitest is kept while a file's consecutive cases have its mode and config, and
// closed (its memory collected) when either changes or the file ends. Each has its folder, the
// worker's (`tmp/e2e/<worker>/<mode>/<config>/`, `VITEST_POOL_ID`: files run in parallel, one per
// worker at a time; the plugin linked in its `node_modules`): a case's files are written
// in, the previous case's removed, each change told to the kept Vitest as its watcher would
// (`invalidateFile`). A Storybook mode's folder is a Storybook project (`storybookFiles`), its
// `node_modules` the `storybook/` workspace's, its plugins Storybook's Vitest addon's
// (`storybookTest()`, whose preset gives the project `@lotun/storybook-cucumber`'s), its features
// without Storybook steps on the empty stories' meta where the case says so (the repository's
// links transform, set before each run).
import { playwright } from "@vitest/browser-playwright";
import { Console } from "node:console";
import { appendFileSync, existsSync } from "node:fs";
import {
  mkdir,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { createLogger, type PluginOption } from "vite";
import { inject } from "vitest";
import {
  type BrowserCommand,
  type CliOptions,
  createVitest,
  parseCLI,
  type Vitest,
} from "vitest/node";
import type * as LinksTransform from "../../../packages/storybook-cucumber/src/core/stories/linksTransform.ts";
import type * as PluginConfig from "../../../packages/vitest-cucumber/src/config.ts";
import { withGlobPath } from "../../../packages/vitest-cucumber/src/core/utils/negatedGlob.ts";
import { slash } from "../../../packages/vitest-cucumber/src/utils/slash.ts";
import { sourcePattern } from "../../../vitest.utils.ts";
import type { Config, Engine, Mode } from "../../types/cases.ts";
import type { Run } from "../../types/results.ts";
import type {} from "../../utils/browsers.ts";
import {
  engineOf,
  hostOf,
  isStorybookProject,
  isStorybookVitestProject,
  storybookUIModes,
  textIn,
} from "../../utils/cases.ts";
import {
  loadModule,
  moduleFile,
  packageFolder,
  type PackageName,
} from "../../utils/packages.ts";
import { resultsOf, withoutDebugLinks } from "../../utils/testResults.ts";

const { cucumber } = await loadModule<typeof PluginConfig>(
  "vitest-cucumber",
  "config",
);
const { defaultLinks: linksTo, setLinksTransform } = await loadModule<
  typeof LinksTransform
>("storybook-cucumber", "core/stories/linksTransform");

const repository = path.resolve(import.meta.dirname, "../../..");

/** The `storybook/` workspace: Storybook's packages (`node_modules`). */
const storybookWorkspace = path.join(repository, "storybook");

/** The stories file a case's features without Storybook steps run on, and its one story. */
const emptyStories = "src/Empty.stories.ts";
const emptyStory = "Basic";

/**
 * The stories files of a Storybook project (a feature's stories file is one of Storybook's): the
 * cases' (in `src/`, or next to their features) and the empty stories, which it always matches
 * (Storybook warns of a glob no file matches).
 */
const casesStories = "{src,features}/**/*.stories.ts";

/** The addon's links transform module (a build's `main.ts` imports it: `storybookFiles`). */
const linksTransformModule = moduleFile(
  "storybook-cucumber",
  "core/stories/linksTransform",
);

/**
 * The preset a kept `storybook dev` server tells the harness with of a switch's saves
 * (`../../utils/storybookDevSeen.ts`; `storybookFiles`).
 */
const devSeenPreset = slash(
  path.join(repository, "e2e/utils/storybookDevSeen.ts"),
);

/** The plugin telling what a run from Storybook's UI ran (`vitestConfig`). */
const runResultsModule = slash(
  path.join(repository, "e2e/utils/storybookRunResults.ts"),
);

/** This worker's folders (`tmp/e2e/<worker>/`): no other worker's file writes there meanwhile. */
export const workerDir = path.join(
  repository,
  "tmp/e2e",
  process.env.VITEST_POOL_ID ?? "0",
);

/** The base config every case has, its own config's over it. */
const base = {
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

/** The run's browser server of `engine` (`../../utils/browsers.ts`: launched where its modes run). */
const endpointOf = (engine: Engine) => {
  const endpoint = inject("browserEndpoints")[engine];
  if (endpoint === undefined) {
    throw new Error(
      `No ${engine} server in this run: e2e/utils/browsers.ts launches it only where the e2e project's files have one of its modes`,
    );
  }
  return endpoint;
};

/**
 * Browser mode's options in `mode`: its engine, the run's own (`../../utils/browsers.ts`, connected
 * to), headless, no screenshot of a failure (its path in the output), the harness's command.
 */
const browserOptions = (mode: Mode) => ({
  enabled: true,
  headless: true,
  provider: playwright({
    connectOptions: { wsEndpoint: endpointOf(engineOf(mode)) },
  }),
  instances: [{ browser: engineOf(mode) }],
  screenshotFailures: false,
  commands: { appendLog },
});

/**
 * A nested Vitest's options in `mode`, in `dir` with `config` (over the base ones) and `options`
 * (the harness's own); browser mode's browser (`browserOptions`, the config's browser options over
 * it) unless its config file has its own. The plugin's modules are loaded by Node, as a user's install loads them from `node_modules`
 * (`sourcePattern`: `packages/<name>/src/` is outside `node_modules`, Vitest would inline them;
 * the e2e project's own config has the same). While this repository's coverage collects its
 * subprocesses' (`NODE_V8_COVERAGE`, set as the worker's coverage starts), its workers write theirs
 * before Vitest stops them with SIGTERM (`../../utils/exitOnSigterm.ts`): without it, nothing of the
 * plugin's worker code is counted.
 *
 * A vm pool (`vmForks`, `vmThreads`) loads an external module itself, a `.ts` one without stripping
 * its types (a `SyntaxError`, `docs/content/developers/issues.mdx` 43: the repository's only, a
 * user's plugin is JavaScript): it's left to Vite there, and its workers write no coverage (`NODE_V8_COVERAGE` emptied in their `env`): an
 * inlined module's counts, read as Node's type stripping places them, land on other lines, and
 * merged with the other rows' they wiped those (`vmThreads`' threads run in this process and wrote
 * theirs as they ended: 88.6% statements on 2026-12-04, `errorAt` never counted).
 */
const vitestOptions = (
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
    // In the project's folder, made again for each Vitest: Vitest finds a cached module by its path
    // and its text, not by what its imports resolve to. In the repository's cache, a packed run got
    // support files cached on the sources, with the sources' plugin in them.
    fsModuleCachePath: path.join(dir, "node_modules/.vitest-cache"),
    ...options,
    // A Storybook project's test files are its stories (the addon's `include`, from `main.ts`).
    ...(config?.configFile === undefined &&
      !isStorybookVitestProject(mode) &&
      base.vitest),
    ...(isStorybookVitestProject(mode)
      ? { ...config?.vitest, include: undefined }
      : config?.vitest),
    // Storybook's addon disables file writing unless set: an annotation's attachment kept, as in
    // node and browser mode (`storybook/suite/vitest.config.ts`). The stories files, Storybook's
    // stories (`storybookFiles`), never test files (a case checks its features' tests; a case's
    // stories serve its scenarios, as a slow one: `../../cases/storybook/lateStory.ts`), as a
    // project leaves them out: Vitest's `--exclude`, added to the addon's own. A config's
    // `storiesTested` keeps them.
    ...(isStorybookVitestProject(mode) && {
      api: { allowWrite: true },
      cliExclude: config?.storiesTested ? [] : ["**/*.stories.ts"],
    }),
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

/** Storybook's Vitest addon's plugin, as the `storybook/` workspace resolves it (not the root's). */
const storybookTest = async (configDir: string) => {
  // Its plugin loads `main.ts` with Storybook's own TypeScript hook, registered in this process, and
  // the addon's preset through it: while coverage runs, the repository's modules loaded as Node
  // loads them instead (`../../utils/sourceLoader.ts`, as a build's `buildEnv` preloads it).
  if (process.env.NODE_V8_COVERAGE) {
    await import("../../utils/sourceLoader.ts");
  }
  const { resolve } = createRequire(
    path.join(storybookWorkspace, "package.json"),
  );
  const load = (entry: string): Promise<unknown> =>
    import(pathToFileURL(resolve(entry)).href);
  // Its warnings and errors alone: it says of each project made here that it wrote its
  // `storybook.lock`, to be committed.
  const { logger } = (await load("storybook/internal/node-logger")) as {
    logger: { setLogLevel: (level: "warn") => void };
  };
  logger.setLogLevel("warn");
  const { storybookTest: plugin } = (await load(
    "@storybook/addon-vitest/vitest-plugin",
  )) as {
    storybookTest: (options: { configDir: string }) => Promise<PluginOption>;
  };
  return plugin({ configDir });
};

/**
 * The Vite plugins a Vitest in `mode` gets in `dir`: the plugin's (`cucumber()`), or in a Storybook
 * mode Storybook's Vitest addon's; then the config's; none with a config file.
 */
const pluginsOf = (
  mode: Mode,
  dir: string,
  config: Config | undefined,
): PluginOption[] =>
  config?.configFile === undefined
    ? [
        isStorybookVitestProject(mode)
          ? storybookTest(path.join(dir, ".storybook"))
          : cucumber({ ...base.plugin, ...config?.plugin }),
        ...(config?.plugins ?? []),
      ]
    : [];

/**
 * A Storybook mode's project files with `config`: its `.storybook/` (the addon with the plugin's
 * options, then the config's own addons; its stories the test files' globs and the stories files,
 * `casesStories`, or the config's own, and its `import` the support code's, all from
 * `.storybook/`), the empty stories (one story, rendering nothing). No stories file is a test file
 * (`vitestOptions`). Its default test files' globs are the feature files alone, not the base
 * `include`'s Markdown ones: Storybook warns of every glob no file matches ("No story files
 * found"), and no Storybook case has one (a case's config naming `.feature.md` in its `include`
 * gets them). `linksModule`: the
 * repository's links transform module, from `.storybook/`, which its `main.ts` then sets to the
 * default links (a build's: Storybook's own process, where the e2e process's setting never is; as
 * `storybook/suite/.storybook/main.ts` sets them; story tests set them in this process, per run).
 * `devSeen`: the harness' preset last in its addons (a kept `storybook dev` server's,
 * `devSeenPreset`).
 */
const storybookFiles = (
  config: Config | undefined,
  linksModule?: string,
  devSeen = false,
) => {
  const include =
    config?.vitest?.include ??
    base.vitest.include.filter((glob) => !glob.endsWith(".feature.md"));
  const plugin: Record<string, unknown> = { ...base.plugin, ...config?.plugin };
  // The addon entry's `import` from `.storybook/`, as `stories` (a case's from the project's root,
  // as node and browser mode's; anything but globs as written, for the plugin's own check).
  const globs = plugin["import"];
  const options = Array.isArray(globs)
    ? {
        ...plugin,
        import: globs.map((glob: unknown) =>
          typeof glob === "string" && !path.isAbsolute(glob)
            ? withGlobPath(glob, (from) => `../${from}`)
            : glob,
        ),
      }
    : plugin;
  return {
    ".storybook/main.ts": `import { cucumber } from "@lotun/storybook-cucumber/config";
${
  linksModule === undefined
    ? ""
    : `import { defaultLinks, setLinksTransform } from ${JSON.stringify(linksModule)};

setLinksTransform(defaultLinks(${JSON.stringify(emptyStories)}, ${JSON.stringify(emptyStory)}));
`
}
export default {
  stories: ${JSON.stringify(config?.stories ?? [...include, casesStories].map((glob) => `../${glob}`))},
  addons: ["@storybook/addon-vitest", cucumber(${JSON.stringify(options)})${(
    config?.addons ?? []
  )
    .map((addon) => `, ${JSON.stringify(addon)}`)
    .join("")}${devSeen ? `, ${JSON.stringify(devSeenPreset)}` : ""}],
  framework: "@storybook/react-vite",
};
`,
    ".storybook/preview.ts": "export default {};\n",
    [emptyStories]: `export default { title: "Empty", render: () => null };\nexport const ${emptyStory} = {};\n`,
  };
};

/**
 * The `vitest.config.ts` of a project of Storybook's own UI (in `dir`), as Storybook's Vitest addon has
 * a user write it, with `config`'s timeouts and tags: the addon reads them for the UI, and Storybook's
 * own Vitest runs on it as stories are run from the UI (`./storybookRun.ts`: the run's browser server,
 * the harness' plugin).
 */
const vitestConfig = (
  dir: string,
  { testTimeout, hookTimeout, tags }: Config["vitest"] = {},
) => `import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { runResults } from ${JSON.stringify(runResultsModule)};

export default {
  plugins: [
    storybookTest({ configDir: ${JSON.stringify(path.join(dir, ".storybook"))} }),
    runResults(${JSON.stringify(dir)}),
  ],
  test: {
    ...${JSON.stringify({ testTimeout, hookTimeout, tags })},
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright({
        connectOptions: { wsEndpoint: ${JSON.stringify(endpointOf("chromium"))} },
      }),
      instances: [{ browser: "chromium" }],
    },
  },
};
`;

/** A folder's own files in `mode` (the config's, `package.json`, a Storybook project's): every other one is a case's. */
const ownFilesOf = (mode: Mode, config: Config | undefined) => [
  "package.json",
  ...Object.keys(config?.files ?? {}),
  ...(isStorybookProject(mode) ? Object.keys(storybookFiles(config)) : []),
];

/** Links the repository's packages `names` in `dir`'s `node_modules`, this run's (`packageFolder`). */
const linkPackages = async (dir: string, names: PackageName[]) => {
  const scope = path.join(dir, "node_modules/@lotun");
  await mkdir(scope, { recursive: true });
  for (const name of names) {
    await symlink(packageFolder(name), path.join(scope, name), "dir");
  }
};

/**
 * A Storybook project's `node_modules` in `dir`: a link to each of the `storybook/` workspace's
 * (Storybook, React), its caches its own, and both of this repository's packages.
 */
const linkStorybookPackages = async (dir: string) => {
  const from = path.join(storybookWorkspace, "node_modules");
  await mkdir(path.join(dir, "node_modules"), { recursive: true });
  for (const entry of await readdir(from)) {
    if (![".vite", ".vite-temp", ".cache", ".bin", "@lotun"].includes(entry)) {
      await symlink(
        path.join(from, entry),
        path.join(dir, "node_modules", entry),
        "dir",
      );
    }
  }
  await linkPackages(dir, ["vitest-cucumber", "storybook-cucumber"]);
};

/** A Vitest open for a mode and a config, in its folder, and what it printed. */
interface Open {
  key: string;
  dir: string;
  vitest: Vitest;
  /** What it printed as it started, and since `clearOutput`. */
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
 * Every file of a mode's project in `dir` with `config` and a case's `files`, by path from its root:
 * a Storybook project's (`storybookFiles`), the config's, the case's.
 */
export const projectFilesOf = (
  mode: Mode,
  dir: string,
  config: Config | undefined,
  files: Record<string, string>,
  /** Whether its `main.ts` sets the default links (Storybook's own process: `storybookFiles`). */
  defaultLinks = false,
  /** Whether it's a kept `storybook dev`'s: its addons end with the harness' preset (`storybookFiles`). */
  devSeen = false,
): Record<string, string> => ({
  ...(isStorybookProject(mode)
    ? storybookFiles(
        config,
        defaultLinks
          ? slash(
              path.relative(path.join(dir, ".storybook"), linksTransformModule),
            )
          : undefined,
        devSeen,
      )
    : {}),
  ...(storybookUIModes.includes(mode) && {
    "vitest.config.ts": vitestConfig(dir, config?.vitest),
  }),
  ...Object.fromEntries(
    Object.entries(config?.files ?? {}).map(([name, text]) => [
      name,
      textIn(text, mode, name),
    ]),
  ),
  ...files,
});

/**
 * A mode's empty folder, `name` in this worker's (made again): the plugin linked as its
 * `node_modules`' (a user's install; a Storybook project's the `storybook/` workspace's), its
 * `package.json`.
 */
export const emptyFolder = async (mode: Mode, name: string) => {
  const dir = path.join(workerDir, mode, name);
  // Windows: a process just stopped (a dev server, its esbuild) may hold it a moment (`EBUSY`).
  await rm(dir, { recursive: true, force: true, maxRetries: 10 });
  if (isStorybookProject(mode)) {
    await linkStorybookPackages(dir);
  } else {
    await linkPackages(dir, ["vitest-cucumber"]);
  }
  await writeFile(path.join(dir, "package.json"), '{ "type": "module" }\n');
  return dir;
};

/**
 * The folder of a mode's config, this worker's (`emptyFolder`), the config's files and the first
 * case's `files` written in (as a user's are when Vitest starts: the plugin declares their tags as
 * it sets the project up).
 */
export const folderOf = async (
  mode: Mode,
  config: Config | undefined,
  files: Record<string, string>,
  name = config?.name ?? "base",
  /** Whether its `main.ts` sets the default links (a build's: `storybookFiles`). */
  defaultLinks = false,
) => {
  const dir = await emptyFolder(mode, name);
  for (const [file, content] of Object.entries(
    projectFilesOf(mode, dir, config, files, defaultLinks),
  )) {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), content);
  }
  return dir;
};

/**
 * A new Vitest for `mode` and `config` in `dir`, with `options` over theirs, printing to `output`,
 * once `begin` began it (`standalone()`, a watching one's `start(filters)`). Throws `StartFailed`
 * if it doesn't start, the Vitest closed.
 */
export const startedVitest = async (
  mode: Mode,
  dir: string,
  config: Config | undefined,
  options: CliOptions,
  output: ReturnType<typeof capture>,
  begin: (vitest: Vitest) => Promise<unknown>,
) => {
  let vitest: Vitest | undefined;
  try {
    vitest = await createVitest(
      vitestOptions(mode, dir, config, options),
      {
        plugins: pluginsOf(mode, dir, config),
        // What Vite logs before Vitest's own logger is set, as the config loads (one that fails
        // to load: "failed to load config from …"), goes to the run's output, as the CLI prints
        // it, not to this worker's. Vitest replaces it once the config has loaded.
        customLogger: createLogger("info", {
          console: new Console(output.stream),
          allowClearScreen: false,
        }),
      },
      { stdout: output.stream, stderr: output.stream },
    );
    await begin(vitest);
    return vitest;
  } catch (error) {
    await vitest?.close();
    throw new StartFailed(error);
  }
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
  const vitest = await startedVitest(
    mode,
    dir,
    config,
    { watch: false },
    output,
    (started) => started.standalone(),
  );
  // What it printed as it started is each of its runs' output too: a user's run starts its own.
  const atStart = output.text();
  open = {
    key,
    dir,
    vitest,
    output: () => atStart + output.text(),
    clearOutput: output.clear,
    ownFiles: new Set(
      ownFilesOf(mode, config).map((file) => path.join(dir, file)),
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

/**
 * A file of the open Vitest's folder changed: as its watcher would tell it, by its module id (with
 * `/`, as the watcher gives it: Vitest looks it up as it is, a Windows path finding nothing).
 */
const changed = ({ vitest }: Open, file: string) => {
  const id = slash(file);
  vitest.invalidateFile(id);
  vitest.logger.clearHighlightCache(id);
};

/**
 * The files in `dir`, its subfolders' too, but its own `node_modules`'s; a link never followed. A
 * Storybook folder's `node_modules` links `storybook/`'s, whose `@lotun/vitest-cucumber` is the
 * repository (its `tmp/e2e/` this folder again): a recursive `readdir` follows links on Node 26.13
 * and walks that without end (~300 MB/s of native memory, 2026-11-24).
 */
export const filesOf = async (dir: string, root = dir): Promise<string[]> => {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isFile()) {
      files.push(file);
    } else if (
      entry.isDirectory() &&
      file !== path.join(root, "node_modules")
    ) {
      files.push(...(await filesOf(file, root)));
    }
  }
  return files;
};

/**
 * Writes a case's files into the open folder, the previous case's others removed first. A file
 * that already has the case's text stays on disk: a new Vitest's first case is written before it
 * starts (`folderOf`), and Vite's dependency scan, reading the support code as the Vitest starts,
 * would find a file missing between its removal and its write (the scan's error then in the run's
 * output, no dependency pre-bundled).
 */
const writeCase = async (current: Open, files: Record<string, string>) => {
  const texts = new Map(
    Object.entries(files).map(([name, content]) => [
      path.join(current.dir, name),
      content,
    ]),
  );
  // Whatever the last case wrote, and what its run wrote (a log, …), but the folder's own.
  for (const file of await filesOf(current.dir)) {
    if (!current.ownFiles.has(file) && !texts.has(file)) {
      await rm(file, { force: true });
      changed(current, file);
    }
  }
  for (const [file, content] of texts) {
    const written = await readFile(file, "utf8").catch(() => undefined);
    if (written !== content) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, content);
    }
    changed(current, file);
  }
};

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
  defaultLinks = false,
  command = "vitest run",
}: {
  mode: Mode;
  config: Config | undefined;
  files: Record<string, string>;
  added?: Record<string, string>;
  /** In a Storybook mode: features without Storybook steps run on the empty stories' meta. */
  defaultLinks?: boolean;
  command?: string;
}): Promise<Run> => {
  const { filter, options } = parseCLI(command);
  const others = Object.keys(options).filter((option) => !perRun.has(option));
  if (others.length > 0) {
    throw new Error(
      `"${command}" has options a kept Vitest can't take per run (${others.join(", ")}): give them a named config (e2e/cases/configs.ts)`,
    );
  }
  // `parseCLI` gives a command's filters and options, not its name.
  const [, name] = command.trim().split(/\s+/);
  const list = name === "list";
  // Vitest's static parse reads the project's resolved pattern, never the one set per run.
  if (list && options.testNamePattern !== undefined) {
    throw new Error(
      `"${command}": a list's -t is a start option (Vitest's static parse reads the resolved config's): give it a named config (e2e/cases/configs.ts, \`testNamePattern\`)`,
    );
  }
  // Read as each feature's module is made: set before the Vitest starts (Storybook's index, made
  // then) and before each run (a kept Vitest serves the next case).
  setLinksTransform(
    isStorybookVitestProject(mode) && defaultLinks
      ? linksTo(emptyStories, emptyStory)
      : undefined,
  );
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
      output: withoutDebugLinks(stripVTControlCharacters(current.output())),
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
