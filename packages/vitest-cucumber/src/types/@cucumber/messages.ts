// `@lotun/vitest-cucumber/@cucumber/messages`: cucumber's message types, as the plugin's public
// types show them (a hook's `pickle` and `result`), re-exported. Not imported by a user's code: the
// plugin's own types import them from here, so a project that emits declarations names them by
// this entry (its own `@cucumber/messages` is another package, or none: TS2883). The addon's types
// do too (`@lotun/storybook-cucumber`, which has no `@cucumber/messages` of its own: the plugin's
// plans are what it reads). Its path stays as it is: users' declarations name it. Types only: the
// entry has a `types` condition alone (`package.json`), so Node refuses it and nothing of it loads
// at run time. Yet `export *`, not `export type *`: tsdown's declarations of the latter lose its
// types (`docs/content/developers/issues.mdx` 50), so its declarations list cucumber's values too,
// which only an import by hand would meet. Anywhere.
export * from "@cucumber/messages";
