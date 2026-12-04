// The named configs the cases use (each needing a Vitest of its own).
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import path from "node:path";
import type { Plugin } from "vitest/config";
import { config } from "../utils/cases.ts";

/** A Vite plugin's `configureVitest`. */
type ConfigureVitest = Extract<
  Plugin["configureVitest"],
  (...args: never[]) => unknown
>;

/** Options as a JavaScript config may give them, whatever their type says (a wrong one's case). */
const untyped = (options: Record<string, unknown>) =>
  options as Partial<CucumberOptions>;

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

/** Cucumber's `backtrace`: errors with every frame, the plugin's too. */
export const backtrace = config("backtrace", { plugin: { backtrace: true } });

/** No `import` (the base config's taken away): the plugin's error as it's made. */
export const missingImport = config("missingImport", {
  plugin: untyped({ import: undefined }),
});

/** `import` a glob, not a list of them. */
export const importNotArray = config("importNotArray", {
  plugin: untyped({ import: "features/**/*.ts" }),
});

/** A `language` Gherkin doesn't have. */
export const unknownLanguage = config("unknownLanguage", {
  plugin: { language: "xx" },
});

/** A `compatibility` library the plugin doesn't know. */
export const unknownCompatibility = config("unknownCompatibility", {
  plugin: untyped({ compatibility: ["cucumber"] }),
});

/** Cucumber's own support code run as cucumber's (`@cucumber/cucumber`'s imports). */
export const compatible = config("compatible", {
  plugin: { compatibility: ["@cucumber/cucumber"] },
});

/** Vitest's `retry`: a failed test run again, twice. */
export const retried = config("retried", { vitest: { retry: 2 } });

/** A Gherkin tag's own Vitest definition: `@flaky` scenarios retried once. */
export const flakyTag = config("flakyTag", {
  vitest: { tags: [{ name: "@flaky", retry: 1 }] },
});

/** Vitest's `sequence.concurrent`: every test concurrent unless it says otherwise. */
export const concurrentSequence = config("concurrentSequence", {
  vitest: { sequence: { concurrent: true } },
});

/** A short Vitest test timeout: a step that never ends is aborted by it. */
export const shortTimeout = config("shortTimeout", {
  vitest: { testTimeout: 200 },
});

/** Vitest's `environment` for the whole run: a DOM. */
export const happyDom = config("happyDom", {
  vitest: { environment: "happy-dom" },
});

/** A setup file's fake timers (`vi.useFakeTimers()`), cucumber's code too, a short test timeout. */
export const fakeTimers = config("fakeTimers", {
  plugin: { compatibility: ["@cucumber/cucumber"] },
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

/** `isolate: false`, one worker, cucumber's code run as cucumber's: its feature files share cucumber. */
export const compatibleNotIsolated = config("compatibleNotIsolated", {
  plugin: { compatibility: ["@cucumber/cucumber"] },
  vitest: { isolate: false, maxWorkers: 1 },
});

/**
 * A Vitest pool, with what a worker of it runs: cucumber's code too, a setup file's fake timers
 * (`vi.useFakeTimers()`), a short test timeout.
 */
const pooled = (pool: "forks" | "threads" | "vmForks" | "vmThreads") =>
  config(pool, {
    plugin: { compatibility: ["@cucumber/cucumber"] },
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
const firstSetupFile = (text: string) => ({
  plugins: [
    {
      name: "setup-file-first",
      configureVitest: async ({ project }: Parameters<ConfigureVitest>[0]) => {
        const { setupFiles } = project.config;
        for (
          let wait = 0;
          wait < 1000 && !setupFiles.some((file) => file.includes("setupFile"));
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

/** A setup file that imports cucumber before the plugin's, cucumber's code run as cucumber's. */
export const cucumberFirst = config("cucumberFirst", {
  plugin: { compatibility: ["@cucumber/cucumber"] },
  ...firstSetupFile(`
import "@cucumber/cucumber";
`),
});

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

/** A package of a monorepo: its own config file, the plugin's support code in it. */
const packageConfig = (name: string) => `
import { cucumber } from "@lotun/vitest-cucumber/config";
import { defineConfig } from "vitest/config";

export default defineConfig(() => ({
  plugins: [cucumber({ import: ["features/**/*.ts"] })],
  test: { name: "${name}", include: ["features/**/*.feature"] },
}));
`;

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

/** A monorepo's package as Vitest's root (\`vitest --root packages/a\`): its own config file. */
export const packageRoot = config("packageRoot", {
  configFile: "packages/a/vitest.config.ts",
  root: "packages/a",
  files: packages,
});
