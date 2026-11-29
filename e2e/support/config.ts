// A scenario's Vitest config files, as the steps write them: the scenario's own (or the default
// one, see `./project.ts`) in `vitest.scenario.ts` next to it, and `vitest.config.ts`, which
// exports it with what this repository needs of every run (`withRepository`), whatever the
// scenario's config is.
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { inject } from "vitest";
import type {} from "./chromium.ts";
import type { Engine, Host } from "./modes.ts";
import { relative, resolve, slash } from "./paths.ts";

/**
 * The plugin's modules, loaded by Node as its users' are (in `node_modules`, Vitest externalizes
 * them): this repository's `src/` is outside `node_modules`, Vitest would inline them.
 */
const pluginModules = new RegExp(
  `^${RegExp.escape(resolve(import.meta.dirname, "../../src"))}/`,
);

/**
 * The workers' Node options while this repository's coverage collects its subprocesses' (it sets
 * `NODE_V8_COVERAGE` as it starts, after this module loads): their coverage written as Vitest stops
 * them (see `../utils/exitOnSigterm.ts`).
 */
const coverageExecArgv = () =>
  process.env.NODE_V8_COVERAGE
    ? [
        "--import",
        pathToFileURL(
          path.resolve(import.meta.dirname, "../utils/exitOnSigterm.ts"),
        ).href,
      ]
    : [];

interface TestConfig {
  server?: { deps?: { external?: (string | RegExp)[] } };
  execArgv?: string[];
  projects?: unknown[];
}

/** Whether `browser` is a browser config whose every instance is Chromium. */
const isChromiumOnly = (browser: unknown): browser is object =>
  typeof browser === "object" &&
  browser !== null &&
  "instances" in browser &&
  Array.isArray(browser.instances) &&
  browser.instances.length > 0 &&
  browser.instances.every(
    (instance: unknown) =>
      typeof instance === "object" &&
      instance !== null &&
      "browser" in instance &&
      instance.browser === "chromium",
  );

/**
 * `test` with its browser on the run's shared Chromium (`./chromium.ts`, its endpoint
 * `wsEndpoint`) when each of its instances is Chromium, as the default configs' (`./project.ts`): a
 * scenario's own `provider: playwright()` would launch a Chromium of its own. Others (Firefox,
 * WebKit) launch their own, as they are.
 */
const onSharedChromium = (test: object, wsEndpoint: string | undefined) =>
  wsEndpoint && "browser" in test && isChromiumOnly(test.browser)
    ? {
        ...test,
        browser: {
          ...test.browser,
          provider: playwright({ connectOptions: { wsEndpoint } }),
        },
      }
    : test;

/** An inline project's `test` on the shared Chromium (see `onSharedChromium`); others as they are. */
const projectOnSharedChromium = (
  project: unknown,
  wsEndpoint: string | undefined,
) =>
  typeof project === "object" &&
  project !== null &&
  "test" in project &&
  typeof project.test === "object" &&
  project.test !== null
    ? { ...project, test: onSharedChromium(project.test, wsEndpoint) }
    : project;

/**
 * A scenario's config, with what this repository needs, in its root `test`: its inline projects
 * inherit it; projects in files of their own get it from their own config (also written here). A
 * config function (the default configs': `./project.ts`) is called first.
 */
export const withRepository = (
  exported: { test?: TestConfig } | (() => { test?: TestConfig }),
  /** The run's shared Chromium (`./chromium.ts`): the scenario's Chromium-only browsers on it. */
  chromium?: string,
) => {
  const config = typeof exported === "function" ? exported() : exported;
  if (typeof config !== "object") {
    throw new Error(
      "A scenario's Vitest config must export an object or a function",
    );
  }
  const { test = {} } = config;
  return {
    ...config,
    test: {
      ...onSharedChromium(test, chromium),
      ...(test.projects && {
        projects: test.projects.map((project) =>
          projectOnSharedChromium(project, chromium),
        ),
      }),
      execArgv: [...(test.execArgv ?? []), ...coverageExecArgv()],
      server: {
        ...test.server,
        deps: {
          ...test.server?.deps,
          external: [...(test.server?.deps?.external ?? []), pluginModules],
        },
      },
    },
  };
};

/**
 * Throws if a run of Vitest transformed any of the plugin's modules on the Node side, in a project
 * that uses the plugin: they must be loaded by Node, as its users' are (see `withRepository`; the
 * repository's own config, too). Other projects (e.g. unit tests of `src/`) may transform them. A
 * module Vite transformed has a `transformResult` in its environment's module graph; one Node loads is only resolved there. The
 * environments the browser consumes are left out: the page loads the plugin's modules from Vite.
 */
export const checkPluginModules = (vitest: {
  projects: readonly {
    name: string;
    vite: {
      config: { plugins: readonly { name: string }[] };
      environments: Record<
        string,
        {
          config: { consumer: string };
          moduleGraph: {
            fileToModulesMap: Map<string, Set<{ transformResult: unknown }>>;
          };
        }
      >;
    };
  }[];
}) => {
  const src = `${resolve(import.meta.dirname, "../../src")}/`;
  const usePlugin = vitest.projects.filter(({ vite }) =>
    vite.config.plugins.some(({ name }) => name.startsWith("vitest-cucumber:")),
  );
  const transformed = usePlugin.flatMap((project) =>
    Object.entries(project.vite.environments)
      .filter(([, environment]) => environment.config.consumer !== "client")
      .flatMap(([name, { moduleGraph }]) =>
        [...moduleGraph.fileToModulesMap]
          .filter(
            ([file, modules]) =>
              slash(file).startsWith(src) &&
              [...modules].some(({ transformResult }) => transformResult),
          )
          .map(
            ([file]) =>
              `${project.name || "(root)"} ${name}: ${relative(src, file)}`,
          ),
      ),
  );
  if (transformed.length > 0) {
    throw new Error(
      `Vitest transformed the plugin's modules, instead of Node loading them (is \`server.deps.external\` missing from the config?):\n${transformed.join("\n")}`,
    );
  }
};

/** A Vite plugin, or plugins (as a config lists them: arrays nested). */
type Plugins = unknown;

interface ProjectConfig {
  plugins?: Plugins[];
  test?: TestConfig & {
    include?: string[];
    projects?: unknown[];
    browser?: Record<string, unknown>;
  };
}

/** Whether `plugins` has the plugin's (a `vitest-cucumber:` one, its array's). */
const hasCucumber = (plugins: Plugins[] = []): boolean =>
  plugins.flat(Infinity).some((plugin) => isCucumber(plugin));

/** Whether `plugin` is one of the plugin's (`vitest-cucumber:`). */
const isCucumber = (plugin: unknown) =>
  typeof plugin === "object" &&
  plugin !== null &&
  String((plugin as { name?: unknown }).name).startsWith("vitest-cucumber:");

/** Whether a `projects` entry is an inline project (not a file's or a glob's). */
const isProject = (entry: unknown): entry is ProjectConfig =>
  typeof entry === "object" && entry !== null;

/** `config`'s root project and each inline one, through `project` (a project in a file of its own as it is). */
const eachProject = (
  config: ProjectConfig,
  project: (config: ProjectConfig) => ProjectConfig,
): ProjectConfig => {
  const root = project(config);
  return {
    ...root,
    ...(root.test?.projects && {
      test: {
        ...root.test,
        projects: root.test.projects.map((inline) =>
          isProject(inline) ? project(inline) : inline,
        ),
      },
    }),
  };
};

/**
 * A scenario's own config in a mode (`../steps/vitest.ts`'s `in <mode> mode`): each inline
 * project's browser the mode's, or the root's if it has none (a root's browser is its inline
 * projects' too, one instance more of the same name: Vitest's startup error). `browser()` makes a
 * new one each (Vitest names a project's instances in place): enabled but in node mode, its
 * engine's one instance; their other browser options kept. A config that needs browsers of its own
 * runs in no mode (`When I run vitest`), as it is.
 */
export const inMode = (
  config: ProjectConfig,
  browser: () => Record<string, unknown>,
): ProjectConfig => {
  const withBrowser = (project: ProjectConfig): ProjectConfig => ({
    ...project,
    test: {
      ...project.test,
      browser: { ...project.test?.browser, ...browser() },
    },
  });
  const projects = config.test?.projects;
  return projects
    ? {
        ...config,
        test: {
          ...config.test,
          projects: projects.map((inline) =>
            isProject(inline) ? withBrowser(inline) : inline,
          ),
        },
      }
    : withBrowser(config);
};

/**
 * A scenario's config as a Storybook project's (a `storybook` mode, `./storybookProject.ts`): each
 * of its projects with the plugin (the root config, or an inline project) is the addon's, `before`
 * (`react()`) and `after` (`storybookTest()`) around its own plugins, without its `include` (the
 * addon's test files are Storybook's `stories`: it ignores one, with a warning); any other project
 * is as it is (its browser the mode's: `inMode`). Its `cucumber(…)` is taken out: a Storybook
 * project gets the plugin from its addon entry in `.storybook/main.ts`, with the harness's default
 * options (a scenario's own config in a storybook mode passes those).
 */
export const asStorybook = (
  config: ProjectConfig,
  { before, after }: { before: Plugins[]; after: Plugins[] },
): ProjectConfig => {
  const project = <Project extends ProjectConfig>(config: Project): Project => {
    if (!hasCucumber(config.plugins)) {
      return config;
    }
    const { include: _include, ...test } = config.test ?? {};
    const others = (config.plugins ?? [])
      .flat(Infinity)
      .filter((own) => !isCucumber(own));
    return { ...config, plugins: [...before, ...others, ...after], test };
  };
  return eachProject(config, project);
};

/** The module a config exports the scenario's from, next to it. */
const SCENARIO_CONFIG = "vitest.scenario.ts";

/** A mode's host and engine (`./modes.ts`). */
interface ModeParts {
  host: Host;
  engine: Engine;
}

/**
 * The config `name` exporting the scenario's (`module`, next to it), with what the repository
 * needs: a function, its plugins (Storybook's) made per Vitest (see `./project.ts`'s
 * `defaultConfig`), its Chromium browsers on the run's shared one. In a `mode`, the scenario's own
 * config with the mode's browser (`inMode`: node mode's disabled; Firefox and WebKit launched by
 * Playwright), in a Storybook mode a Storybook project's (`asStorybook`).
 */
const configWrapper = (module = SCENARIO_CONFIG, mode?: ModeParts) => {
  const harness = JSON.stringify(import.meta.filename);
  const chromium = JSON.stringify(inject("e2eChromium"));
  const scenario = `import config from ${JSON.stringify(`./${module}`)};`;
  if (!mode) {
    return `import { withRepository } from ${harness};
${scenario}

export default () => withRepository(config, ${chromium});
`;
  }
  const browser =
    mode.host === "node"
      ? "() => ({ enabled: false })"
      : `() => ({
  enabled: true,
  headless: true,
  provider: playwright(),
  instances: [{ browser: "${mode.engine}" }],
  screenshotFailures: false,
})`;
  const own = `typeof config === "function" ? config() : config`;
  return mode.host === "storybook"
    ? `import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { asStorybook, inMode, withRepository } from ${harness};
${scenario}

export default () =>
  withRepository(
    inMode(
      asStorybook(${own}, {
        before: [react()],
        after: [storybookTest({ configDir: path.join(import.meta.dirname, ".storybook") })],
      }),
      ${browser.replaceAll("\n", "\n      ")},
    ),
    ${chromium},
  );
`
    : `import { playwright } from "@vitest/browser-playwright";
import { inMode, withRepository } from ${harness};
${scenario}

export default () =>
  withRepository(inMode(${own}, ${browser.replaceAll("\n", "\n  ")}), ${chromium});
`;
};

/**
 * Writes a Vitest config (`name`: e.g. `packages/a/vitest.config.ts`, in the scenario's project) of
 * `content`, with the scenario's `write`: `content` in a module next to it (`module`), which the
 * config exports. A config changed while Vitest watches names a new module: the config file alone
 * changes then, as a user's does (a module it imports changing too would rerun the files before
 * Vitest restarts).
 */
export const writeConfig = async (
  scenario: { write(name: string, content: string): Promise<void> },
  name: string,
  content: string,
  module = SCENARIO_CONFIG,
) => {
  await scenario.write(path.join(path.dirname(name), module), content);
  await scenario.write(name, configWrapper(module));
};

/**
 * The scenario's own config `name` in a mode (`./project.ts`'s `writeDefaultConfig`): its browser
 * the mode's, in a Storybook mode a Storybook project's (see `configWrapper`).
 */
export const writeModeWrapper = (
  scenario: { write(name: string, content: string): Promise<void> },
  name: string,
  mode: ModeParts,
) => scenario.write(name, configWrapper(SCENARIO_CONFIG, mode));
