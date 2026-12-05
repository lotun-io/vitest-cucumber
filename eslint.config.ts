import pluginN from "eslint-plugin-n";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import { pageExcluded, pagePackages } from "./src/core/browser/pageModules.ts";

/**
 * The packages page code may import as values: the pre-bundled ones and the plugin's own (loaded by
 * path, `pageModules.ts`), and Vitest's, which its page serves.
 */
const pageImports = [
  ...pagePackages,
  ...pageExcluded,
  "vitest",
  "vitest/browser",
]
  .map((name) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

export default defineConfig(
  // Build output: Storybook's static builds (`storybook/`, `example/`), the docs site's (`docs/`);
  // the fixtures, spikes and e2e scenarios' projects (`tmp/`).
  globalIgnores(["**/storybook-static/", "docs/.next/", "docs/out/", "tmp/"]),
  {
    // The plugin, and the harness that runs it: the e2e scenarios, the compatibility kit; the
    // workspace's packages (`packages/`).
    files: [
      "src/**/*.ts",
      "e2e/**/*.ts",
      "compatibility/**/*.ts",
      "packages/*/src/**/*.ts",
      "packages/*/compatibility/**/*.ts",
    ],
    extends: [
      ...tseslint.configs.strict,
      pluginN.configs["flat/recommended-module"],
    ],
    // Type information, for the rules that need it (`no-deprecated`): each file's `tsconfig.json`.
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      n: {
        version: ">=24.0.0",
        typescriptExtensionMap: [[".ts", ".ts"]],
      },
    },
    rules: {
      "@typescript-eslint/no-deprecated": "warn",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "separate-type-imports" },
      ],
      "n/file-extension-in-import": ["error", "always"],
      "n/prefer-node-protocol": "error",
      // A property left out of a rest copy (`const { a: _a, ...rest } = object`).
      "@typescript-eslint/no-unused-vars": [
        "error",
        { ignoreRestSiblings: true },
      ],
      // No function called where it's written (`(() => …)()`, `(async () => …)()`, `(function () {
      // … })()`): a promise chain. What the function first awaited goes into `Promise.resolve(…)`,
      // the rest into `then` (`Promise.resolve(previous).then(async () => …)`), so it starts when
      // the function's code would have.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.type=/^(ArrowFunctionExpression|FunctionExpression)$/]",
          message:
            "No anonymous function called where it's written: chain a promise, `Promise.resolve(whatItFirstAwaited).then(async () => …)`.",
        },
      ],
    },
  },
  {
    // Main's and node mode's code but Storybook's own: never Storybook as a value (an optional peer:
    // a node or browser mode project, without it, loads this). Only the preset reaches Storybook's
    // modules (`core/storybook/`, `core/storybookPlugin.ts`), and only Storybook loads the preset.
    // The page's code is the next rule's (no package but the pre-bundled ones, nothing of `core/`).
    files: ["src/*.ts", "src/core/**/*.ts", "src/worker/node/**/*.ts"],
    ignores: [
      "src/core/storybook/**",
      "src/core/storybookPlugin.ts",
      "src/**/__tests__/**",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(storybook|@storybook/.+)(/.*)?$",
              allowTypeImports: true,
              message:
                "Storybook is an optional peer: only the preset's modules (`core/storybook/`) import it.",
            },
            {
              regex: "^\\.\\.?/(.*/)?(storybook/|storybookPlugin\\.ts$)",
              allowTypeImports: true,
              message:
                "Storybook's modules import Storybook: only the preset reaches them, or a project without Storybook would load it.",
            },
          ],
        },
      ],
    },
  },
  {
    // Runs in the page (browser mode): no Node.js, nothing of main's or node mode's, and cucumber's
    // types only (the page's `@cucumber/cucumber` is the plugin's stand-in, `worker/cucumber/page.ts`).
    files: ["src/worker/**/*.ts", "src/utils/**/*.ts", "src/types/**/*.ts"],
    ignores: ["src/worker/node/**", "src/**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@cucumber/cucumber",
              allowTypeImports: true,
              message:
                "Types only: in the page, `@cucumber/cucumber` is the plugin's stand-in.",
            },
          ],
          patterns: [
            {
              group: ["node:*"],
              allowTypeImports: true,
              message: "Runs in the page (browser mode): no Node.js.",
            },
            {
              group: ["**/core/**", "**/node/**"],
              allowTypeImports: true,
              message:
                "Runs in the page (browser mode): main's and node mode's code needs Node.js.",
            },
            {
              // Any other package: Vite's scanner can't see the page's imports (behind `.feature`
              // files), so one found mid-run reloads the page; pre-bundled ones only.
              regex: `^(?!\\.|node:|@cucumber/cucumber(/|$)|(${pageImports})$)`,
              allowTypeImports: true,
              message:
                "Runs in the page (browser mode): a package must be pre-bundled first, in `pagePackages` (`core/browser/pageModules.ts`), or imported for its types only.",
            },
            {
              group: ["@cucumber/cucumber/*"],
              allowTypeImports: true,
              message: "Types only: cucumber's runner doesn't run in the page.",
            },
          ],
        },
      ],
    },
  },
);
