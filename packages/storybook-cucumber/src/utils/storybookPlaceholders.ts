// The Storybook steps' placeholders (`notes/storybook.md`, "Scenarios as tests of stories"): a step
// definition whose cucumber expression has one links its scenario to a story, or its feature to a
// stories file. The user words the steps; a placeholder is cucumber's `{string}` under another name
// (the user's call, 2026-11-27: the feature writes the value in quotes, `Given the "Primary" story`,
// the step gets it without them): Storybook's hosts define each one as an alias of `{string}`
// (`storybookParameterTypes`, the runtime's built-in types of a host: `{string}`'s options,
// `builtInParameterType`, renamed, not in snippets, no message; the user's call 2026-12-09, replacing 2026-11-27's
// rewrite of each expression to `{string}`), and main's scan the same, by the runtime's own
// registry (`../core/stories/storybookSteps.ts`), so
// cucumber reads, and words its errors on, the expression as written, and main links each scenario
// as cucumber will match its steps. Its one cost, cucumber's own for `{float}`, `{double}` and
// `{bigdecimal}`: a regular expression's group written as `{string}`'s pattern matches four types,
// none preferential, cucumber's ambiguous parameter type error (Storybook's hosts only; the user
// can make a type of that pattern preferential). Node and browser mode define none: a step with a
// placeholder there has an undefined parameter type. The names are namespaced (`storybook:`): no
// app's own parameter type has such a name. Everywhere.

import {
  builtInParameterType,
  type HostParameterType,
} from "@lotun/vitest-cucumber/internal/platform";

/** The placeholders, by what each names: a story, a story the steps mount, the stories file. */
export const storybookPlaceholders = {
  /** A story of the stories file (an export name, or `default`: the meta): Storybook renders it before the steps. */
  story: "storybook:story",
  /** A story of the stories file (an export name, or `default`: the meta): the steps mount it. */
  storyUnmounted: "storybook:storyUnmounted",
  /** The feature's stories file (a path: from the project's root, or the feature's folder with `./`). */
  storiesFile: "storybook:storiesFile",
} as const;

/** The placeholders' names (`storybook:story`, …). */
const placeholderNames = new Set<string>(Object.values(storybookPlaceholders));

/**
 * A parameter of a cucumber expression (`{name}`, its name group 1), as cucumber reads one: not
 * after an escaping `\` (`\{name}` is text; `\\{name}`, an escaped `\` then a parameter).
 */
const parameter = /(?<=(?:^|[^\\])(?:\\\\)*)\{([^{}]*)\}/g;

/** The names of cucumber expression `expression`'s parameters, in order (`{}`'s: `""`). */
export const parameterNamesOf = (expression: string) =>
  [...expression.matchAll(parameter)].map(([, name = ""]) => name);

/** Whether cucumber expression `expression` has one of the plugin's placeholders (not as text). */
export const hasStorybookPlaceholder = (expression: string) =>
  parameterNamesOf(expression).some((name) => placeholderNames.has(name));

/**
 * The placeholders as Storybook's hosts define them: each one an alias of cucumber's `{string}`,
 * never in a snippet (every quoted text's snippet would have them, before `{string}`: cucumber
 * sorts types of one match by name).
 */
export const storybookParameterTypes: readonly HostParameterType[] = [
  ...placeholderNames,
].map((name) => ({
  ...builtInParameterType("string"),
  name,
  useForSnippets: false,
}));
