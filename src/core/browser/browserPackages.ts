// What the browser loads of the plugin's: the packages its browser code and its runtime import,
// pre-bundled as Vite starts (Vite's scanner reads the test files to find them and can't read a
// feature file: a package found only as the page first imports it is pre-bundled then, and Vite
// reloads the page mid-run); and the plugin never pre-bundled. Each package as the plugin resolves
// it (`a > b`): the runtime's are the plugin's own dependencies too (its build puts the runtime
// inside the plugin, `dist/packages/cucumber-runtime/`; in this repository it's a workspace
// package, its packages the same files). ESLint's browser rule allows the browser code these
// packages alone (`eslint.config.ts`).

/** Every package the plugin's browser code imports, by name. */
export const browserPackages = [
  // The plugin's browser code (`../../worker/`): errors serialized as Vitest sends a test's, an
  // assertion's diff made where its values are (Storybook's page), a call's stack parsed,
  // cucumber's messages' statuses, the summary's missing parameter types.
  "@vitest/utils/serialize",
  "@vitest/utils/error",
  "@vitest/utils/source-map",
  "@cucumber/messages",
  "@cucumber/cucumber-expressions",
  // The runtime's (`@lotun/cucumber-runtime`): cucumber's composition library, its tag
  // expressions, the support code's message ids, a thrown value's text.
  "@cucumber/core",
  "@cucumber/tag-expressions",
  "uuid",
  "@vitest/utils/display",
];

/** `optimizeDeps.include`'s: each as the plugin resolves it. */
export const browserDependencies = browserPackages.map(
  (name) => `@lotun/vitest-cucumber > ${name}`,
);

/**
 * `optimizeDeps.exclude`'s: the plugin itself (and its runtime, a package of its own in this
 * repository). The page loads the plugin's modules by path (each feature module imports its feature
 * runtime), and the support code imports the plugin by name: a pre-bundled copy would be a second
 * copy of its state (the recording of the support code's calls).
 */
export const browserExcluded = [
  "@lotun/vitest-cucumber",
  "@lotun/cucumber-runtime",
];
