// What the browser loads of the plugin's: the packages its browser code and its runtime import,
// pre-bundled as Vite starts (Vite's scanner reads the test files to find them and can't read a
// feature file: a package found only as the page first imports it is pre-bundled then, and Vite
// reloads the page mid-run); and the plugin never pre-bundled. Each package as its importer
// resolves it (`a > b`): the plugin's own through the plugin, the runtime's own
// (`@lotun/cucumber-runtime`, the plugin's dependency) through the runtime, since the plugin has
// none of them itself. ESLint's browser rule allows the plugin's browser code its own packages
// alone (`eslint.config.ts`). Main only.

/** Every package the plugin's browser code imports, by name. */
export const browserPackages = [
  // Errors serialized as Vitest sends a test's, a call's stack parsed, a thrown value's text
  // (the runtime's too), cucumber's messages' statuses, the summary's missing parameter types.
  "@vitest/utils/serialize",
  "@vitest/utils/source-map",
  "@vitest/utils/display",
  "@cucumber/messages",
  "@cucumber/cucumber-expressions",
];

/** The packages the runtime alone imports: cucumber's composition library, its tag expressions, its ids. */
const runtimePackages = ["@cucumber/core", "@cucumber/tag-expressions", "uuid"];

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
