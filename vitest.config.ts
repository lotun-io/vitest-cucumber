import { cucumber } from "@lotun/vitest-cucumber/config";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import { defineConfig } from "vitest/config";
import { docsProjects } from "./docs/vitest.config.ts";
import {
  allocatorEnv,
  e2eMaxWorkers,
  failFeaturesSkipped,
  isPartialRun,
  nodeSourceCoverage,
  packagesPattern,
  sourcePattern,
} from "./vitest.utils.ts";

export default defineConfig({
  // `src/`'s and the packages' coverage as Node runs them (see `./vitest.utils.ts`'s `nodeSourceCoverage`).
  plugins: [nodeSourceCoverage([sourcePattern, packagesPattern])],
  // The e2e scenarios' projects (`tmp/e2e/`) and the fixtures: their configs and `package.json`
  // files are Vitest's rerun triggers, a watched run would rerun on its own.
  server: {
    watch: {
      ignored: ["**/tmp/**"],
    },
  },
  test: {
    reporters: ["default"],
    environment: "node",
    // The workers' allocators return freed memory at once (see `./vitest.utils.ts`).
    env: allocatorEnv,
    // Every e2e scenario runs Vitest on a project of its own. Vitest's reporters only read the
    // root config's threshold, not a project's.
    slowTestThreshold: 10_000,
    // The plugin's modules and the workspace packages', loaded by Node as their users' are (in
    // `node_modules`, Vitest externalizes them): `src/` and `packages/*/src/` are outside
    // `node_modules`, Vitest would inline them. Every project inherits it.
    server: {
      deps: {
        external: [sourcePattern, packagesPattern],
      },
    },
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage",
      include: [
        "src/**/*.ts",
        "packages/storybook-cucumber/src/**/*.ts",
        "packages/cucumber-runtime/src/**/*.ts",
      ],
      exclude: [
        "src/**/__*__/**",
        "packages/storybook-cucumber/src/**/__*__/**",
        "packages/cucumber-runtime/src/**/__*__/**",
      ],
      ...(!isPartialRun && {
        thresholds: {
          statements: 90,
          branches: 80,
          functions: 90,
          lines: 90,
        },
      }),
      autoAttachSubprocess: true,
    },
    projects: [
      {
        test: {
          name: "unit",
          sequence: {
            groupOrder: 0,
          },
          include: [
            "src/**/__tests__/**/*.test.ts",
            "e2e/**/__tests__/**/*.test.ts",
            "packages/storybook-cucumber/src/**/__tests__/**/*.test.ts",
            "packages/cucumber-runtime/src/**/__tests__/**/*.test.ts",
          ],
          // What the plugin provides its workers (here none runs it).
          globalSetup: ["src/__tests__/provide.ts"],
        },
      },
      {
        // Cucumber's compatibility kit on the runtime (`packages/cucumber-runtime/cck/`): plain
        // tests, the plugin not involved. The kit's samples import its reference implementation,
        // `@cucumber/fake-cucumber`: the kit's recorder instead (`cck/fakeCucumber.ts`). The
        // samples are a package's files: inlined, Vite transforms them, so the alias applies (Node
        // would load them itself). With `unit`, in the first group.
        resolve: {
          alias: [
            {
              find: /^@cucumber\/fake-cucumber$/,
              replacement: path.resolve(
                import.meta.dirname,
                "packages/cucumber-runtime/cck/fakeCucumber.ts",
              ),
            },
          ],
        },
        test: {
          name: "cck",
          sequence: {
            groupOrder: 1,
          },
          include: ["packages/cucumber-runtime/cck/**/*.test.ts"],
          server: { deps: { inline: [/@cucumber\/compatibility-kit/] } },
          // A native cucumber run is a process, about a second a sample, until it's cached.
          testTimeout: 30_000,
        },
      },
      {
        plugins: [cucumber({ import: ["features/**/*.ts"] })],
        test: {
          name: "node",
          sequence: {
            groupOrder: 2,
          },
          include: ["features/**/*.feature"],
          // `features/fail/` fails on purpose (the failures to look at): left out unless the command
          // names it (`pnpm test --project node features/fail/`).
          exclude: failFeaturesSkipped ? ["features/fail/**"] : undefined,
        },
      },
      {
        // The same features in the page (browser mode), as `node` runs them.
        plugins: [cucumber({ import: ["features/**/*.ts"] })],
        test: {
          name: "browser",
          sequence: {
            groupOrder: 3,
          },
          include: ["features/**/*.feature"],
          exclude: failFeaturesSkipped ? ["features/fail/**"] : undefined,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: "chromium" }],
            screenshotFailures: false,
          },
        },
      },
      {
        // The same features as Storybook's story tests (`storybook/suite/vitest.config.ts`, on
        // `storybook/suite/.storybook/`: each scenario a story, all on
        // `storybook/suite/Empty.stories.ts`, a meta only, by the repository's links transform), as
        // `node` and `browser` run them. That file alone: a project extending a
        // file doesn't inherit this config (its plugins are written there). Its name given again:
        // an extended file's isn't the project's.
        extends: "./storybook/suite/vitest.config.ts",
        test: {
          name: "storybook",
          sequence: {
            groupOrder: 4,
          },
        },
      },
      // The docs' examples, each a project written by following its page, in the modes the page
      // names (`docs/vitest.config.ts`), with the Storybook project's group. The
      // plugin's modules external as in every project here: a project extending a snippet's own
      // config file doesn't inherit this config's.
      ...docsProjects([
        nodeSourceCoverage([sourcePattern, packagesPattern]),
      ]).map((project) => ({
        ...project,
        test: {
          ...project.test,
          sequence: { groupOrder: 4 },
          server: { deps: { external: [sourcePattern, packagesPattern] } },
        },
      })),
      {
        // The e2e cases (`e2e/cases/`), run by their generated feature files (`e2e/features/<mode>/`,
        // `pnpm e2e:generate`), in Vitest's own order (a failed file first, then the longest), in parallel
        // (`e2eMaxWorkers`: a nested Vitest open per worker, in the worker's folders,
        // `e2e/features/support/harness.ts`). Each file in a process of its own (`isolate`,
        // Vitest's default; the user's call 2026-12-03, replacing `isolate: false`): its nested
        // Vitests' memory, native memory too, goes back as the process ends, at the cost of a
        // nested Vitest's start per file. Its steps written with the plugin's own API: the plugin
        // runs its own suite.
        plugins: [
          cucumber({
            import: ["e2e/features/support/**/*.ts"],
          }),
        ],
        test: {
          name: "e2e",
          sequence: {
            groupOrder: 5,
          },
          include: ["e2e/features/**/*.feature"],
          // A browser server per engine for the run, every nested browser mode Vitest's.
          globalSetup: ["e2e/utils/browsers.ts"],
          maxWorkers: e2eMaxWorkers,
          // A case's run starts a nested Vitest (its Vite server, its workers).
          testTimeout: 90_000,
          hookTimeout: 90_000,
          // Lets the harness collect the garbage as it closes a nested Vitest
          // (`e2e/features/support/harness.ts`' `collectGarbage`, which does nothing without it):
          // the native memory its objects hold goes back then, not as V8 gets round to it. It
          // counts where a file's process opens more than one Vitest (a watch case has its own);
          // a file's last Vitest's memory goes back with its process.
          execArgv: ["--expose-gc"],
        },
      },
    ],
  },
});
