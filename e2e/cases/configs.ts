// The named configs the cases use (each needing a Vitest of its own).
import type * as PluginConfig from "@lotun/vitest-cucumber/config";
import path from "node:path";
import type { Plugin } from "vitest/config";
import { byMode, config } from "../utils/cases.ts";
import { loadModule } from "../utils/packages.ts";

const { cucumber, cucumberCompatibility } = await loadModule<
  typeof PluginConfig
>("vitest-cucumber", "config");

/** A Vite plugin's `configureVitest`. */
type ConfigureVitest = Extract<
  Plugin["configureVitest"],
  (...args: never[]) => unknown
>;

/** Cucumber's own support code run as cucumber's: `cucumberCompatibility()`, one per config. */
const compatibility = () => [cucumberCompatibility("@cucumber/cucumber")];

/** Options as a JavaScript config may give them, whatever their type says (a wrong one's case). */
const untyped = (options: Record<string, unknown>) =>
  options as Partial<PluginConfig.CucumberOptions>;

export const notStrict = config("notStrict", { plugin: { strict: false } });

/** `--tags-filter @smoke`: a start option, so a Vitest of its own. */
export const smokeTags = config("smokeTags", {
  vitest: { tagsFilter: ["@smoke"] },
});

/** `-t Removing` for `vitest list`: its static parse reads it from the config only. */
export const removingOnly = config("removingOnly", {
  vitest: { testNamePattern: "Removing" },
});

/** Vitest's `isolate: false`, one worker: its feature files share their worker. */
export const notIsolated = config("notIsolated", {
  vitest: { isolate: false, maxWorkers: 1 },
});

/** The project's own `include`: `specs/`' feature files only. */
export const specsInclude = config("specsInclude", {
  vitest: { include: ["specs/**/*.feature"] },
});

/** Feature files and Vitest's own test files in one project. */
export const withTestFiles = config("withTestFiles", {
  vitest: { include: ["features/**/*.feature", "specs/**/*.test.ts"] },
});

/** A Vitest config that throws: Storybook's UI has no timeouts and tags to read. */
export const brokenVitestConfig = config("brokenVitestConfig", {
  files: { "vitest.config.ts": 'throw new Error("no such setting");\n' },
});

/**
 * No setting: a step package is there before Vite starts, which looks for the packages to pre-bundle
 * then only.
 */
export const stepPackage = config("stepPackage", {});

/** Browser mode's two pages (two workers): a file runs in one while the other is gone. */
export const twoPages = config("twoPages", { vitest: { maxWorkers: 2 } });

/** Browser mode's two instances of one browser, named: each runs every feature file. */
export const twoInstances = config("twoInstances", {
  vitest: {
    browser: {
      instances: [
        { browser: "chromium", name: "one" },
        { browser: "chromium", name: "two" },
      ],
    },
  },
});

/** The project's own `onStackTrace`: its `src/helpers.ts` frames left out. */
export const userStackFilter = config("userStackFilter", {
  vitest: {
    onStackTrace: (_error, frame) => !frame.file.includes("src/helpers.ts"),
  },
});

/** Vitest's V8 coverage of the project's `src/` and support code, its json report. */
export const coverageReport = config("coverageReport", {
  vitest: {
    coverage: {
      enabled: true,
      provider: "v8",
      include: ["src/**/*.ts", "features/**/*.ts"],
      reporter: ["json"],
    },
  },
});

/** New snapshots written, in CI too (Vitest's default there: a new one fails). */
export const newSnapshots = config("newSnapshots", {
  vitest: { update: "new" },
});

/** Vitest's `bail` at the first failure, one worker. */
export const bailOne = config("bailOne", {
  vitest: { bail: 1, maxWorkers: 1 },
});

/** That `bail`, two workers: a file fails while the other's scenario runs. */
export const bailTwoWorkers = config("bailTwoWorkers", {
  vitest: { bail: 1, maxWorkers: 2 },
});

/** Cucumber's `backtrace`: errors with every frame, the plugin's too. */
export const backtrace = config("backtrace", { plugin: { backtrace: true } });

/** No `import` (the base config's taken away): the plugin's error as it's made. */
export const missingImport = config("missingImport", {
  plugin: untyped({ import: undefined }),
});

/** `import` with negated globs: a folder, first in the list, and a pattern, last. */
export const negatedImport = config("negatedImport", {
  plugin: {
    import: [
      "!features/support/old",
      "features/support/**/*.ts",
      "features/steps/**/*.ts",
      "!**/*.draft.ts",
    ],
  },
});

/** `import` a glob, not a list of them. */
export const importNotArray = config("importNotArray", {
  plugin: untyped({ import: "features/**/*.ts" }),
});

/** A `language` Gherkin doesn't have. */
export const unknownLanguage = config("unknownLanguage", {
  plugin: { language: "xx" },
});

/** Cucumber's own support code run as cucumber's (`@cucumber/cucumber`'s imports). */
export const compatible = config("compatible", { plugins: compatibility() });

/** `isolate: false`, one worker, cucumber's code run as cucumber's: its feature files share cucumber. */
export const compatibleNotIsolated = config("compatibleNotIsolated", {
  plugins: compatibility(),
  vitest: { isolate: false, maxWorkers: 1 },
});

/** Cucumber's code run as cucumber's, two workers. */
export const compatibleTwoWorkers = config("compatibleTwoWorkers", {
  plugins: compatibility(),
  vitest: { maxWorkers: 2 },
});

/** A project's own config file with `plugins` (its text), its feature files Vitest's tests. */
const pluginsConfigFile = (imports: string, plugins: string) => `
import { ${imports} } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [${plugins}],
  test: { include: ["features/**/*.feature"] },
}));
`;

/** `cucumberCompatibility()` without `cucumber()` (a config file of its own: no base `cucumber()`). */
export const compatibilityAlone = config("compatibilityAlone", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": pluginsConfigFile(
      "cucumberCompatibility",
      'cucumberCompatibility("@cucumber/cucumber")',
    ),
  },
});

/** `cucumberCompatibility()` of a library it doesn't run (JavaScript: nothing checks its type). */
export const unknownCompatibility = config("unknownCompatibility", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": pluginsConfigFile(
      "cucumber, cucumberCompatibility",
      'cucumber({ import: ["features/**/*.ts"] }), cucumberCompatibility("cucumber" as never)',
    ),
  },
});

/** Vitest's `retry`: a failed test run again, twice. */
export const retried = config("retried", { vitest: { retry: 2 } });

/** A Gherkin tag's own Vitest definition: `@flaky` scenarios retried once. */
export const flakyTag = config("flakyTag", {
  vitest: { tags: [{ name: "@flaky", retry: 1 }] },
});

/**
 * That tag defined by one project alone, its others' too as Vitest shares tags: one with the plugin
 * before it, one after it, one without the plugin.
 */
export const flakyTagElsewhere = config("flakyTagElsewhere", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

const features = (name: string) => ({
  plugins: [cucumber({ import: ["features/**/*.ts"] })],
  test: { name, include: [\`features/\${name}/*.feature\`] },
});

export default defineConfig(() => ({
  test: {
    projects: [
      features("before"),
      { test: { name: "plain", include: ["specs/plain.test.ts"] } },
      {
        test: {
          name: "defining",
          include: ["specs/defining.test.ts"],
          tags: [{ name: "@flaky", retry: 1 }],
        },
      },
      features("after"),
    ],
  },
}));
`,
  },
});

/** Vitest's `sequence.concurrent`: every test concurrent unless it says otherwise. */
export const concurrentSequence = config("concurrentSequence", {
  vitest: { sequence: { concurrent: true } },
});

/** Short Vitest test and hook timeouts: what a scenario's steps have together, what each hook has. */
export const shortTimeout = config("shortTimeout", {
  vitest: { testTimeout: 2000, hookTimeout: 2000 },
});

/** A Gherkin tag with a Vitest `timeout` of its own. */
export const slowTag = config("slowTag", {
  vitest: { tags: [{ name: "@slow", timeout: 5000 }] },
});

/** A short Vitest hook timeout: a BeforeAll or AfterAll hook that never ends is stopped by it. */
export const shortHookTimeout = config("shortHookTimeout", {
  vitest: { hookTimeout: 2000 },
});

/** That hook timeout, `isolate: false` and one worker: BeforeAll in the first file's `beforeAll`. */
export const notIsolatedShortHookTimeout = config(
  "notIsolatedShortHookTimeout",
  {
    vitest: { hookTimeout: 2000, isolate: false, maxWorkers: 1 },
  },
);

/** That hook timeout and one retry: a story that times out as it loads, its test then run again. */
export const timeoutRetried = config("timeoutRetried", {
  vitest: { hookTimeout: 2000, retry: 1 },
});

/** Vitest's `environment` for the whole run: a DOM. */
export const happyDom = config("happyDom", {
  vitest: { environment: "happy-dom" },
});

/** A setup file's fake timers (`vi.useFakeTimers()`), cucumber's code too, a short test timeout. */
export const fakeTimers = config("fakeTimers", {
  plugins: compatibility(),
  vitest: { setupFiles: ["fake.ts"], testTimeout: 500 },
  files: {
    "fake.ts": `
import { vi } from "vitest";

vi.useFakeTimers();
`,
  },
});

/**
 * `isolate: false`, one worker, a setup file's fake timers: the setup files run again before each
 * feature file, the last file's fakes still on.
 */
export const fakeTimersNotIsolated = config("fakeTimersNotIsolated", {
  vitest: { isolate: false, maxWorkers: 1, setupFiles: ["fake.ts"] },
  files: {
    "fake.ts": `
import { vi } from "vitest";

vi.useFakeTimers();
`,
  },
});

/** Two workers. */
export const twoWorkers = config("twoWorkers", { vitest: { maxWorkers: 2 } });

/**
 * A Vitest pool, with what a worker of it runs: cucumber's code too, a setup file's fake timers
 * (`vi.useFakeTimers()`), a short test timeout.
 */
const pooled = (pool: "forks" | "threads" | "vmForks" | "vmThreads") =>
  config(pool, {
    plugins: compatibility(),
    vitest: { pool, setupFiles: ["fake.ts"], testTimeout: 500 },
    files: {
      "fake.ts": `
import { vi } from "vitest";

vi.useFakeTimers();
`,
    },
  });

export const forks = pooled("forks");
export const threads = pooled("threads");
export const vmForks = pooled("vmForks");
export const vmThreads = pooled("vmThreads");

/**
 * A plugin that puts its setup file (`first.ts`, its text `text`) first once the plugin's is there:
 * it runs before the plugin's. Vitest runs every plugin's `configureVitest` at once (`Promise.all`),
 * and the plugin's puts its setup files first after an `await`: only a hook that does so later, an
 * `async` one, gets ahead of them.
 */
const firstSetupFile = (text: string, after = ["setupFile"]) => ({
  plugins: [
    {
      name: "setup-file-first",
      configureVitest: async ({ project }: Parameters<ConfigureVitest>[0]) => {
        const { setupFiles } = project.config;
        for (
          let wait = 0;
          wait < 1000 &&
          !after.every((name) =>
            setupFiles.some((file) => file.includes(name)),
          );
          wait += 1
        ) {
          await new Promise((resolve) => setTimeout(resolve, 1));
        }
        setupFiles.unshift(path.join(project.config.root, "first.ts"));
      },
    },
  ],
  files: { "first.ts": text },
});

/** A setup file that fakes the timers (`vi.useFakeTimers()`) before the plugin's. */
export const fakedFirst = config(
  "fakedFirst",
  firstSetupFile(`
import { vi } from "vitest";

vi.useFakeTimers();
`),
);

/** A setup file put before the plugins' (`cucumberCompatibility()`'s too), its text `text`. */
const compatibleFirst = (text: string) => {
  const first = firstSetupFile(text, ["setupFile", "compatibilitySetup"]);
  return { ...first, plugins: [...first.plugins, ...compatibility()] };
};

/** A setup file that imports cucumber before the plugins', cucumber's code run as cucumber's. */
export const cucumberFirst = config(
  "cucumberFirst",
  compatibleFirst(`
import "@cucumber/cucumber";
`),
);

/** A setup file that requires cucumber before the plugins', cucumber's code run as cucumber's. */
export const cucumberRequiredFirst = config(
  "cucumberRequiredFirst",
  compatibleFirst(`
import { createRequire } from "node:module";

createRequire(import.meta.url)("@cucumber/cucumber");
`),
);

/** A project's own Vitest config file: the plugin's options in it, `worldParameters` among them. */
const ownConfigFile = (greeting: string) => `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [
    cucumber({
      import: ["features/support/**/*.ts", "features/steps/**/*.ts"],
      worldParameters: { greeting: "${greeting}" },
    }),
  ],
  test: { include: ["features/**/*.feature"] },
}));
`;

/** The project's own config file (`vitest.config.ts`), its world parameters' greeting "bye". */
export const configFile = config("configFile", {
  configFile: "vitest.config.ts",
  files: { "vitest.config.ts": ownConfigFile("bye") },
});

/**
 * A project's own config file: the plugin's support code in it, `test` its options (lines of
 * `test: { … }`). In browser mode its own browser too (a Chromium of its own, not the run's: Vitest
 * gives a project of a config file no `provider` or `instances` from the command line).
 */
const projectConfigFile = (test: string) => {
  const text = (imports: string, browser: string) => `
import { cucumber } from "@lotun/vitest-cucumber/config";
${imports}import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["features/**/*.ts"] })],
  test: {${test}${browser}
  },
}));
`;
  return byMode({
    node: text("", ""),
    browser: text(
      'import { playwright } from "@vitest/browser-playwright";\n',
      `
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      screenshotFailures: false,
    },`,
    ),
  });
};

/** A package of a monorepo: its own config file. */
const packageConfig = (name: string) =>
  projectConfigFile(`
    name: "${name}",
    include: ["features/**/*.feature"],`);

/** A config file without an `include` of its own: Vitest's default (`*.test.ts`, …). */
export const defaultInclude = config("defaultInclude", {
  configFile: "vitest.config.ts",
  files: { "vitest.config.ts": projectConfigFile("") },
});

/** Two packages' files: each its config file. */
const packages = {
  "packages/a/vitest.config.ts": packageConfig("a"),
  "packages/b/vitest.config.ts": packageConfig("b"),
};

/** A monorepo, run from its root: its config's projects the packages, each its own config file. */
export const monorepo = config("monorepo", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": `
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({ test: { projects: ["packages/*"] } }));
`,
    ...packages,
  },
});

/** A monorepo's package as Vitest's root (`vitest --root packages/a`): its own config file. */
export const packageRoot = config("packageRoot", {
  configFile: "packages/a/vitest.config.ts",
  root: "packages/a",
  files: packages,
});

/** A shared folder's support code next to the project's (a monorepo's package, its packages its own). */
export const sharedFolder = config("sharedFolder", {
  plugin: { import: ["features/**/*.ts", "shared/*.ts"] },
});

/** The stories files' own tests next to the features', as in a user's project. */
export const storiesTested = config("storiesTested", { storiesTested: true });

/** A monorepo's app, its support code in a package next to it: outside Vitest's root. */
export const supportOutside = config("supportOutside", {
  root: "app",
  plugin: { import: ["../shared/**/*.ts"] },
});

/**
 * A project below the folder its packages are installed in (as a monorepo's), one of them, `prices`,
 * served to a page as it is, not pre-bundled: built, with a source map.
 * (Its built file's last line is written in two parts here: Vite would take it for this file's own.)
 */
export const packageAbove = config("packageAbove", {
  root: "app",
  plugins: [
    {
      name: "prices-as-it-is",
      config: () => ({ optimizeDeps: { exclude: ["prices"] } }),
    },
  ],
  files: {
    "node_modules/prices/package.json": `{
  "name": "prices",
  "type": "module",
  "exports": "./dist/index.js"
}
`,
    "node_modules/prices/src/index.ts": `// Comments, so that the source's lines
// aren't the built file's.


export const closed = () => {
  return new Error("the shop is closed");
};
export const priceOf = (): never => {
  throw new Error("no price", { cause: closed() });
};
`,
    "node_modules/prices/dist/index.js": `// src/index.ts
const closed = () => {
\treturn /* @__PURE__ */ new Error("the shop is closed");
};
const priceOf = () => {
\tthrow new Error("no price", { cause: closed() });
};
export { closed, priceOf };

//# ${"sourceMappingURL"}=index.js.map
`,
    "node_modules/prices/dist/index.js.map": `{"version":3,"file":"index.js","names":[],"sources":["../src/index.ts"],"mappings":";AAIA,MAAa,eAAe;CAC1B,uBAAO,IAAI,MAAM,oBAAoB;AACvC;AACA,MAAa,gBAAuB;CAClC,MAAM,IAAI,MAAM,YAAY,EAAE,OAAO,OAAO,EAAE,CAAC;AACjD"}
`,
  },
});

/** A Chromium of a config file's own (Vitest gives it none from the command line). */
const ownBrowser = `{
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: "chromium" }],
      screenshotFailures: false,
    }`;

/**
 * One `cucumber()` in the root config, its projects extending it: one in node mode, one in the
 * browser, whatever the run's mode (its own Chromium).
 */
export const extendingProjects = config("extendingProjects", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["features/**/*.ts"] })],
  test: {
    projects: [
      {
        extends: true,
        test: { name: "in-node", include: ["features/node/**/*.feature"] },
      },
      {
        extends: true,
        test: {
          name: "in-browser",
          include: ["features/browser/**/*.feature"],
          browser: ${ownBrowser},
        },
      },
    ],
  },
}));
`,
  },
});

/**
 * One `cucumber()` value in three projects' own plugins: two in node mode, one in the browser,
 * whatever the run's mode (its own Chromium), each with a root of its own.
 */
export const sharedPlugin = config("sharedPlugin", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig(() => {
  const features = cucumber({ import: ["features/**/*.ts"] });
  const include = ["features/**/*.feature"];
  return {
    test: {
      projects: [
        { plugins: [features], test: { name: "a", root: "packages/a", include } },
        { plugins: [features], test: { name: "b", root: "packages/b", include } },
        {
          plugins: [features],
          test: {
            name: "page",
            root: "packages/page",
            include,
            browser: ${ownBrowser},
          },
        },
      ],
    },
  };
});
`,
  },
});

/** One `cucumber()` in the root config, its projects of other roots extending it (a browser in browser mode). */
export const projectRoots = config("projectRoots", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": byMode({
      node: `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["features/**/*.ts"] })],
  test: {
    projects: [
      { extends: true, test: { name: "a", root: "packages/a", include: ["features/**/*.feature"] } },
      { extends: true, test: { name: "b", root: "packages/b", include: ["features/**/*.feature"] } },
    ],
  },
}));
`,
      browser: `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["features/**/*.ts"] })],
  test: {
    browser: ${ownBrowser},
    projects: [
      { extends: true, test: { name: "a", root: "packages/a", include: ["features/**/*.feature"] } },
      { extends: true, test: { name: "b", root: "packages/b", include: ["features/**/*.feature"] } },
    ],
  },
}));
`,
    }),
  },
});

/**
 * A `cucumber()` in the root config and another of the project extending it: the project's own runs
 * (`packages/vitest-cucumber/src/core/plugin/instances.ts`). The root's `import` finds no support
 * code: were it the one running, every step would be undefined.
 */
export const ownOverInherited = config("ownOverInherited", {
  configFile: "vitest.config.ts",
  files: {
    "vitest.config.ts": byMode({
      node: `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["nothing/**/*.ts"] })],
  test: {
    projects: [
      {
        extends: true,
        plugins: [cucumber({ import: ["features/**/*.ts"] })],
        test: { name: "own", include: ["features/**/*.feature"] },
      },
    ],
  },
}));
`,
      browser: `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["nothing/**/*.ts"] })],
  test: {
    projects: [
      {
        extends: true,
        plugins: [cucumber({ import: ["features/**/*.ts"] })],
        test: {
          name: "own",
          include: ["features/**/*.feature"],
          browser: ${ownBrowser},
        },
      },
    ],
  },
}));
`,
    }),
  },
});

/**
 * A plain `cucumber()` beside Storybook's addon (its preset's): in the project's Vitest config
 * (`plugins`), and in the Vite config that Storybook itself reads (`vite.config.ts`). It steps aside
 * (`packages/vitest-cucumber/src/core/plugin/instances.ts`), the addon's runs the project. Its `import` finds no support
 * code: were it the one running, every step would be undefined.
 */
export const plainCucumber = config("plainCucumber", {
  plugins: cucumber({ import: ["nothing/**/*.ts"] }),
  files: {
    "vite.config.ts": `
import { cucumber } from "@lotun/vitest-cucumber/config";

export default { plugins: [cucumber({ import: ["nothing/**/*.ts"] })] };
`,
  },
});

/**
 * Storybook's docs pages with the addon's block (`@lotun/storybook-cucumber/blocks`' `<Features />`)
 * in the project's own template, after Storybook's own page, as the docs give it (without JSX:
 * the e2e projects have none), every stories file's page made (`autodocs`, the preview's tags; the
 * stories files among Storybook's `stories`, as every Storybook project's).
 * Its own preset (`.storybook/devJsx.ts`, listed as an addon) has Vite pre-bundle
 * `react/jsx-dev-runtime` (Storybook's `optimizeViteDeps`): the repository serves the block from
 * `src/`, its TSX compiled by Vite's dev JSX, and nothing else here names that runtime (the cases'
 * stories call `createElement`; Storybook's React renderer lists `react/jsx-runtime` only), so
 * `storybook dev` found it as the first docs page loaded and reloaded the page. The built block
 * imports `react/jsx-runtime`: a user's project needs none of this.
 */
const docsPagesDefinition = {
  addons: ["@storybook/addon-docs", "./devJsx.ts"],
  files: {
    ".storybook/devJsx.ts": `
export const optimizeViteDeps = ["react/jsx-dev-runtime"];
`,
    ".storybook/preview.ts": `
import { Features } from "@lotun/storybook-cucumber/blocks";
import { DocsPage } from "@storybook/addon-docs/blocks";
import { createElement, Fragment } from "react";

export default {
  tags: ["autodocs"],
  parameters: {
    docs: {
      page: () =>
        createElement(Fragment, null, createElement(DocsPage), createElement(Features)),
    },
  },
};
`,
  },
};

export const docsPages = config("docsPages", docsPagesDefinition);

/**
 * Storybook's `stories` under a `titlePrefix`, an entry each: the stories files' (`App`), the
 * feature files' (`Feat`, which never applies: a feature's stories are listed under its stories
 * file's full title), with `docsPages`' block (a docs page finds its stories file's features).
 */
export const titlePrefix = config("titlePrefix", {
  ...docsPagesDefinition,
  stories: [
    { directory: "../src", files: "**/*.stories.ts", titlePrefix: "App" },
    { directory: "../features", files: "**/*.feature", titlePrefix: "Feat" },
  ],
});

/** A Storybook that Vitest starts (a global setup, `storybookTest`'s `storybookScript`): it has `VITEST`. */
export const startedByVitest = config("startedByVitest", {
  buildEnv: { VITEST: "true" },
});

/**
 * A CSF factories preview (`definePreview`), as the docs give it: Storybook's page has only the
 * annotations it lists, the addon's (`@lotun/storybook-cucumber/preview`) among them.
 */
export const csfFactories = config("csfFactories", {
  files: {
    ".storybook/preview.ts": `
import { cucumber } from "@lotun/storybook-cucumber/preview";
import { definePreview } from "@storybook/react-vite";

export default definePreview({
  addons: [cucumber()],
});
`,
  },
});
