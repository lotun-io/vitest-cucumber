// What the browser loads of the plugin's: the packages its browser code and its runtime import,
// pre-bundled as Vite starts (Vite's scanner reads the test files to find them and can't read a
// feature file: a package found only as the page first imports it is pre-bundled then, and Vite
// reloads the page mid-run); the plugin never pre-bundled, and one copy of it. Each package as its importer
// resolves it (`a > b`): the plugin's through the plugin, the runtime's (`@lotun/cucumber-runtime`,
// the plugin's dependency) through the runtime. A package both import is in both lists: npm and Bun
// install each a copy of its own where another package pins an older version, and a copy not
// pre-bundled can break the page (a CommonJS package it imports has no `default` there). ESLint
// allows the plugin's browser code and the runtime their own list alone (`eslint.config.ts`).
// Main only.

/** Every package the plugin's browser code imports, by name. */
export const browserPackages = [
  // Errors serialized as Vitest sends a test's, a call's stack parsed, a thrown value's text,
  // cucumber's messages' statuses, the summary's missing parameter types.
  "@vitest/utils/serialize",
  "@vitest/utils/source-map",
  "@vitest/utils/display",
  "@cucumber/messages",
  "@cucumber/cucumber-expressions",
];

/** Every package the runtime imports, by name: the plugin's list having it too isn't enough. */
export const runtimePackages = [
  "@cucumber/core",
  "@cucumber/cucumber-expressions",
  "@cucumber/messages",
  "@cucumber/tag-expressions",
  "@vitest/utils/display",
  "@vitest/utils/source-map",
  "uuid",
];

/** `optimizeDeps.include`'s: each as its importer resolves it. */
export const browserDependencies = [
  ...browserPackages.map((name) => `@lotun/vitest-cucumber > ${name}`),
  ...runtimePackages.map(
    (name) => `@lotun/vitest-cucumber > @lotun/cucumber-runtime > ${name}`,
  ),
];

/**
 * `optimizeDeps.exclude`'s: the plugin itself and its runtime. The page loads the plugin's modules by path (each feature module imports its feature
 * runtime), and the support code imports the plugin by name: a pre-bundled copy would be a second
 * copy of its state (the recording of the support code's calls).
 */
export const browserExcluded = [
  "@lotun/vitest-cucumber",
  "@lotun/cucumber-runtime",
];

/**
 * `resolve.dedupe`'s: the project's copy of the plugin, whoever imports it. A shared folder with a
 * copy of its own (a monorepo's package) would bring that copy's packages, which aren't pre-bundled:
 * a CommonJS one breaks the page. Not the runtime: the plugin's dependency, which the project itself
 * may not find (pnpm).
 */
export const browserDeduped = ["@lotun/vitest-cucumber"];
