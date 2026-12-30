import pluginN from "eslint-plugin-n";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import {
  browserExcluded,
  browserPackages,
  runtimePackages,
} from "./packages/vitest-cucumber/src/core/browser/browserPackages.ts";

/** `names` in a pattern: any of them, whole. */
const oneOf = (names: readonly string[]) =>
  names.map((name) => name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

/**
 * The packages browser code may import as values: the pre-bundled ones and the plugin's own
 * (loaded by path, `browserPackages.ts`), and Vitest's, which its page serves.
 */
const browserImports = oneOf([
  ...browserPackages,
  ...browserExcluded,
  "vitest",
  "vitest/browser",
]);

/**
 * What `@lotun/storybook-cucumber`'s browser code may not import (but story tests' own): Node.js,
 * its main's code, story tests' code; a package as a value only the plugin's Vitest-free entry
 * and `packages`.
 */
const addonPagePatterns = (packages: readonly string[]) => [
  {
    group: ["node:*"],
    allowTypeImports: true,
    message: "Runs in the browser: no Node.js.",
  },
  {
    group: ["**/core/**"],
    allowTypeImports: true,
    message: "Runs in the browser: the addon's main code needs Node.js.",
  },
  {
    group: ["**/vitest/**"],
    allowTypeImports: true,
    message:
      "Vitest-free: story tests' code (`worker/vitest/`) is theirs, Storybook's preview has no Vitest.",
  },
  {
    regex: `^(?!\\.|${["@lotun/vitest-cucumber/internal/platform", ...packages]
      .map((name) => `${name.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)
      .join("|")})`,
    allowTypeImports: true,
    message:
      packages.length === 0
        ? "Vitest-free: only the plugin's `/internal/platform`, any other package for its types only."
        : `Vitest-free: only the plugin's \`/internal/platform\` and ${packages.map((name) => `\`${name}\``).join(", ")}, any other package for its types only.`,
  },
];

/** What the plugin's browser code may not import (`src/worker/`, but node mode's, and what it shares). */
const browserPatterns = [
  {
    group: ["node:*"],
    allowTypeImports: true,
    message: "Runs in the browser (browser mode): no Node.js.",
  },
  {
    group: ["**/core/**", "**/node/**"],
    allowTypeImports: true,
    message:
      "Runs in the browser (browser mode): main's and node mode's code needs Node.js.",
  },
  {
    // Any other package: Vite's scanner can't see the page's imports (behind `.feature`
    // files), so one found mid-run reloads the page; pre-bundled ones only.
    regex: `^(?!\\.|node:|@cucumber/cucumber(/|$)|(${browserImports})$)`,
    allowTypeImports: true,
    message:
      "Runs in the browser (browser mode): a package must be pre-bundled first, in `browserPackages` (`core/browser/browserPackages.ts`), or imported for its types only.",
  },
  {
    group: ["@cucumber/cucumber/*"],
    allowTypeImports: true,
    message: "Types only: cucumber's runner doesn't run in the page.",
  },
];

/** Vitest's own page modules: a page with no Vitest (Storybook's preview) can't import them. */
const vitestPatterns = [
  {
    group: ["vitest", "vitest/*", "@vitest/browser", "@vitest/browser*"],
    allowTypeImports: true,
    message:
      "Vitest-free (`src/worker/` but `vitest/`, `browser/` and `node/`): Storybook's preview runs it without Vitest.",
  },
];

/**
 * A function called where it's written (`(() => …)()`, `(async () => …)()`, `(function () { … })()`):
 * a promise chain instead. What the function first awaited goes into `Promise.resolve(…)`, the rest
 * into `then` (`Promise.resolve(previous).then(async () => …)`), so it starts when the function's
 * code would have.
 */
const calledWhereWritten = {
  selector:
    "CallExpression[callee.type=/^(ArrowFunctionExpression|FunctionExpression)$/]",
  message:
    "No anonymous function called where it's written: chain a promise, `Promise.resolve(whatItFirstAwaited).then(async () => …)`.",
};

export default defineConfig(
  // Build output: Storybook's static builds (`storybook/`, `example/`), the docs site's (`docs/`);
  // the fixtures, spikes and e2e scenarios' projects (`tmp/`); `e2e/declarations/`, a workspace of
  // its own installing the packed plugin (as `example/`, outside ESLint: `tsc` is its check).
  globalIgnores([
    "**/storybook-static/",
    "docs/.next/",
    "docs/out/",
    "e2e/declarations/",
    "tmp/",
  ]),
  {
    // The packages, and what runs them: the e2e scenarios, the compatibility kit.
    files: [
      "e2e/**/*.ts",
      "packages/*/src/**/*.{ts,tsx}",
      "packages/*/cck/**/*.ts",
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
        typescriptExtensionMap: [
          [".ts", ".ts"],
          [".tsx", ".tsx"],
        ],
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
      "no-restricted-syntax": ["error", calledWhereWritten],
    },
  },
  {
    // The public entries' types name cucumber's message types by the plugin's own entry
    // (`src/types/@cucumber/messages.ts`): a project that emits declarations names them there.
    // ESLint's own rule, beside typescript-eslint's (one rule's options replace another block's).
    // Not `src/index.ts`: its `Status` is cucumber's own, re-exported (see there).
    files: [
      "packages/vitest-cucumber/src/config.ts",
      "packages/vitest-cucumber/src/types/**/*.ts",
    ],
    ignores: [
      "packages/vitest-cucumber/src/types/@cucumber/**",
      "packages/vitest-cucumber/src/**/__tests__/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@cucumber/messages",
              message:
                "Through `src/types/@cucumber/messages.ts` (the entry `/@cucumber/messages`): a project that emits declarations names cucumber's types by it.",
            },
          ],
        },
      ],
    },
  },
  {
    // Runs in the browser (browser mode): no Node.js, nothing of main's or node mode's, and
    // cucumber's types only (a page has no `@cucumber/cucumber`: an optional peer, node mode's
    // alone, `worker/node/`).
    files: [
      "packages/vitest-cucumber/src/worker/**/*.ts",
      "packages/vitest-cucumber/src/utils/**/*.ts",
      "packages/vitest-cucumber/src/types/**/*.ts",
    ],
    ignores: [
      "packages/vitest-cucumber/src/worker/node/**",
      "packages/vitest-cucumber/src/**/__tests__/**",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@cucumber/cucumber",
              allowTypeImports: true,
              message:
                "Types only: a page has no `@cucumber/cucumber` (an optional peer, node mode's alone).",
            },
          ],
          patterns: browserPatterns,
        },
      ],
    },
  },
  {
    // Vitest-free: what `/internal/platform` reaches, which Storybook's preview runs with no Vitest
    // (`@vitest/utils` is no Vitest page module: a package of its own, pre-bundled). The browser
    // rule's patterns too (this rule replaces it for these files).
    files: [
      "packages/vitest-cucumber/src/worker/**/*.ts",
      "packages/vitest-cucumber/src/utils/**/*.ts",
      "packages/vitest-cucumber/src/types/**/*.ts",
    ],
    ignores: [
      "packages/vitest-cucumber/src/worker/node/**",
      "packages/vitest-cucumber/src/worker/browser/**",
      "packages/vitest-cucumber/src/worker/vitest/**",
      "packages/vitest-cucumber/src/worker/internal.ts",
      "packages/vitest-cucumber/src/**/__tests__/**",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@cucumber/cucumber",
              allowTypeImports: true,
              message:
                "Types only: a page has no `@cucumber/cucumber` (an optional peer, node mode's alone).",
            },
          ],
          patterns: [
            ...browserPatterns,
            ...vitestPatterns,
            {
              group: ["**/vitest/**", "**/browser/**", "**/worker/internal.ts"],
              allowTypeImports: true,
              message:
                "Vitest-free: `vitest/`, `browser/` and `/internal/worker` are Vitest's hosts' only.",
            },
          ],
        },
      ],
    },
  },
  {
    // `@lotun/storybook-cucumber`'s main code (`core/`, its tests too): Storybook's packages only
    // through `core/storybook.ts`, the one list of what main uses of them (internal modules
    // without semver, checked on each Storybook update).
    files: ["packages/storybook-cucumber/src/core/**/*.{ts,tsx}"],
    ignores: ["packages/storybook-cucumber/src/core/storybook.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(storybook|@storybook/[^/]+)(/|$)",
              message:
                "Storybook's packages through `core/storybook.ts`: the one list of what main uses of them.",
            },
          ],
        },
      ],
    },
  },
  {
    // `@lotun/storybook-cucumber`'s browser code (story tests' page, Storybook's preview): no
    // Node.js, nothing of its main's; its one package the plugin's Vitest-free entry (loaded by
    // path, one copy of each browser module), any other for its types only (the browser packages
    // are the plugin's, pre-bundled by its list: `browserPackages.ts`). Story tests' own code
    // (`worker/vitest/`) has its own rule, below.
    files: [
      "packages/storybook-cucumber/src/worker/**/*.{ts,tsx}",
      "packages/storybook-cucumber/src/utils/**/*.ts",
    ],
    ignores: [
      "packages/storybook-cucumber/src/worker/vitest/**",
      "packages/storybook-cucumber/src/**/__tests__/**",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: addonPagePatterns([]) },
      ],
    },
  },
  {
    // Storybook's preview alone (`worker/preview/`): Storybook's instrumenter too. Vite pre-bundles it
    // as Storybook starts: its scan begins at the addon's preview file, which imports it.
    files: ["packages/storybook-cucumber/src/worker/preview/**/*.ts"],
    ignores: ["packages/storybook-cucumber/src/**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: addonPagePatterns(["storybook/internal/instrumenter"]),
        },
      ],
    },
  },
  {
    // The preview's support module, which changes as a support file is saved: one file imports it and
    // accepts its change. Vite would give any other a new address then, the page's one runtime a
    // second. A rule on syntax: the ones on imports don't see an `import()`.
    files: ["packages/storybook-cucumber/src/worker/**/*.{ts,tsx}"],
    ignores: [
      "packages/storybook-cucumber/src/worker/preview/support.ts",
      "packages/storybook-cucumber/src/**/__tests__/**",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        calledWhereWritten,
        {
          selector:
            ":matches(ImportExpression, ImportDeclaration[importKind!='type'])[source.value=/(^|\\/)supportModule\\.ts$/]",
          message:
            "Through `previewSupport` (`worker/preview/support.ts`): the support module changes as a support file is saved, and whatever imports it gets a new address then.",
        },
      ],
    },
  },
  {
    // Storybook's docs blocks (`worker/blocks/`, in the preview's docs pages): React, addon-docs'
    // blocks and Storybook's highlighter too (`storybook/internal/components`, addon-docs'
    // `Source`'s; no preview global: the one copy is the bundle's, Vite's pre-bundle in `storybook
    // dev`), what Storybook's docs pages are made of.
    files: ["packages/storybook-cucumber/src/worker/blocks/**/*.{ts,tsx}"],
    ignores: ["packages/storybook-cucumber/src/**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: addonPagePatterns([
            "react",
            "@storybook/addon-docs/blocks",
            "storybook/internal/components",
          ]),
        },
      ],
    },
  },
  {
    // Story tests' page (`worker/vitest/`): the plugin's browser entries and Vitest.
    files: ["packages/storybook-cucumber/src/worker/vitest/**/*.ts"],
    ignores: ["packages/storybook-cucumber/src/**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:*"],
              allowTypeImports: true,
              message: "Runs in the browser: no Node.js.",
            },
            {
              group: ["**/core/**"],
              allowTypeImports: true,
              message:
                "Runs in the browser: the addon's main code needs Node.js.",
            },
            {
              regex:
                "^(?!\\.|@lotun/vitest-cucumber/internal/(worker|platform)$|vitest$)",
              allowTypeImports: true,
              message:
                "Runs in the browser: only the plugin's browser entries and Vitest, any other package for its types only.",
            },
          ],
        },
      ],
    },
  },
  {
    // `@lotun/cucumber-runtime`: any JavaScript environment (a Vitest worker, a page, Storybook's
    // preview), so no Node.js, and each package it imports as a value on the plugin's list for the
    // page (`browserPackages.ts`), as the runtime's own: npm may install it a copy apart from the
    // plugin's. Its tests and the compatibility kit (`cck/`) run in Node.
    files: ["packages/cucumber-runtime/src/**/*.ts"],
    ignores: ["packages/cucumber-runtime/src/**/__tests__/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:*"],
              allowTypeImports: true,
              message: "Runs in any JavaScript environment: no Node.js.",
            },
            {
              regex: `^(?!\\.|node:|(${oneOf(runtimePackages)})$)`,
              allowTypeImports: true,
              message:
                "Runs in the browser too: a package must be pre-bundled first, in the plugin's `runtimePackages` (`core/browser/browserPackages.ts`), its `browserPackages` having it isn't enough; or imported for its types only.",
            },
          ],
        },
      ],
    },
  },
);
