// The named configs the cases use (each needing a Vitest of its own).
import type { CucumberOptions } from "@lotun/vitest-cucumber/config";
import { config } from "../utils/cases.ts";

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
