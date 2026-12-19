// The Storybook steps' placeholders (`notes/packages.md`, "Scenarios as tests of stories"): a step
// definition whose cucumber expression has one links its scenario to a story, or its feature to a
// stories file. The user words the steps; a placeholder is cucumber's `{string}` under another name
// (the feature writes the value in quotes, `Given the "Primary" story`, the step gets it without
// them): the support code defines them by `.extend(storybookExtension)`, the addon's export (an
// extension, `createExtension`'s: each one `{string}`'s patterns and transform, the World first,
// not in snippets), which types them `string`; no host defines them, so a project without it has cucumber's
// undefined parameter types, as any. Main's scan defines them itself (`storybookParameterTypes`,
// the runtime's built-in types of a host: `{string}`'s options, `builtInParameterType`, renamed),
// by the runtime's own registry (`../core/stories/storybookSteps.ts`): it reads the support files
// without running them, so cucumber reads, and words its errors on, the expression as written, and
// main links each scenario as cucumber will match its steps. Its one cost, cucumber's own for
// `{float}`, `{double}` and `{bigdecimal}`: a regular expression's group written as `{string}`'s
// pattern matches four types, none preferential, cucumber's ambiguous parameter type error (the
// user can make a type of that pattern preferential). The names are namespaced (`storybook:`): no
// app's own parameter type has such a name. Everywhere.

import type {
  Extension,
  ParameterTypeDefinition,
} from "@lotun/vitest-cucumber";
import {
  builtInParameterType,
  createExtension,
  type HostParameterType,
} from "@lotun/vitest-cucumber/internal/platform";

/** The placeholders, by what each names: a story, a story the steps mount, the stories file. */
export const storybookPlaceholders = {
  /** A story of the stories file (an export name): Storybook renders it before the steps. */
  story: "storybook:story",
  /** A story of the stories file (an export name): the steps mount it. */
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

/** Cucumber's `{string}`, whose patterns and transform each placeholder has. */
const stringType = builtInParameterType("string");

/**
 * A placeholder as the support code defines it: `{string}`'s patterns, its transform (the World
 * first, as the plugin calls a transformer), never in a snippet (every quoted text's snippet would
 * have them, before `{string}`: cucumber sorts types of one match by name).
 */
const placeholderType = {
  regexp: stringType.regexp,
  transformer: (_world, ...groups) =>
    String(stringType.transformer?.call(undefined, ...groups)),
  useForSnippets: false,
} satisfies ParameterTypeDefinition<unknown, string>;

/** The placeholders' types: each one a step's `string`. */
type PlaceholderTypes = Record<
  (typeof storybookPlaceholders)[keyof typeof storybookPlaceholders],
  string
>;

/**
 * The Storybook steps' placeholders, for `.extend(storybookExtension)`: each one cucumber's
 * `{string}` under another name, a step's argument a `string`; any World.
 */
export const storybookExtension: Extension<unknown, PlaceholderTypes> =
  createExtension((eb) =>
    eb
      .parameterType(storybookPlaceholders.story, placeholderType)
      .parameterType(storybookPlaceholders.storyUnmounted, placeholderType)
      .parameterType(storybookPlaceholders.storiesFile, placeholderType),
  );

/**
 * The placeholders as main's scan defines them (a host's own types, `{string}`'s options renamed),
 * never in a snippet, as `storybookExtension`'s.
 */
export const storybookParameterTypes: readonly HostParameterType[] = [
  ...placeholderNames,
].map((name) => ({
  ...builtInParameterType("string"),
  name,
  useForSnippets: false,
}));
