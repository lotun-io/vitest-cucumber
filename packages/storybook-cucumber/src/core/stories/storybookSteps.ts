// Storybook: the steps that link a scenario to a story, found in the support code without running
// it. A user words them in their own step definitions, with the plugin's placeholders
// (`../../utils/storybookPlaceholders.ts`: `{string}` under other names, the support code's by
// `defineSupport().extend(storybookExtension)`):
//
//   Given("the {storybook:story} story", (_world, story) => {});
//   Given("the unmounted {storybook:storyUnmounted} story", (_world, story) => {});
//   Given("the stories of {storybook:storiesFile}", (_world, file) => {});
//
// Main needs the links before anything runs (Storybook's index, the story tests), and the support
// code runs only in the page. So a step is found in each support file's syntax tree:
// - what it is: a string literal with one of the plugin's placeholders, the first argument of a
//   step definition (`Given(`, `When(`, `Then(`, `defineStep(`, with TypeScript's type arguments
//   or not: `Given<StoryWorld>(`);
// - how it's read: `oxc-parser`, Vite 8's parser (TypeScript and JSX by the file's extension; a
//   comment is no code, an old copy commented out no step cucumber defines; a file it can't parse
//   is the features' error), its value the literal's;
// - how it matches: compiled as written with the types the support code has in Storybook
//   (cucumber's built-in ones, the placeholders `storybookExtension`'s, aliases of `{string}` here), matching a step's text exactly as
//   cucumber will, and refused as cucumber refuses it there (its error quoting the expression as
//   written).
// A Storybook step has one of the plugin's placeholders, once; another parameter type in it (the
// user's own) is an error: main doesn't know its pattern.
import { CucumberExpression } from "@cucumber/cucumber-expressions";
import {
  createParameterTypeRegistry,
  type Position,
} from "@lotun/vitest-cucumber/internal/core";
import {
  type BindingPattern,
  type CallExpression,
  type ModuleExportName,
  parseSync,
  type PropertyKey,
  Visitor,
} from "oxc-parser";
import {
  hasStorybookPlaceholder,
  parameterNamesOf,
  storybookParameterTypes,
  storybookPlaceholders,
} from "../../utils/storybookPlaceholders.ts";
import { type Located, type Place, withoutFrames } from "../utils/errors.ts";

/** Where something is: a support file's position (its path absolute). */
type At = Position;

/**
 * A Storybook step's expression, as found in a support file: its definition's method (`Given`, …,
 * whatever local name the file calls it by), its value, or its text if it can't be read; or why the
 * file can't be parsed (`at`: where).
 */
type FoundExpression =
  | { at: At; method: string; source: string }
  | { at: At; method: string; unreadable: string }
  | { at: At; unparsable: string };

/** What a step's text links: a story (and whether it's unmounted), a stories file. */
export interface StepLink {
  /** The matching definition: what it is (`Given("the {storybook:story} story")`), its position. */
  place: Place;
  exportName?: string;
  unmounted: boolean;
  storiesFile?: string;
}

/** A placeholder's kind (`story`, `storyUnmounted`, `storiesFile`), by its name. */
const kinds = new Map<string, keyof typeof storybookPlaceholders>(
  Object.entries(storybookPlaceholders).map(([kind, name]) => [
    name,
    kind as keyof typeof storybookPlaceholders,
  ]),
);

/** The names a step is defined with. */
const definitions = new Set(["Given", "When", "Then", "defineStep"]);

/** One of the plugin's placeholders, in a literal's text. */
const placeholder = new RegExp(
  String.raw`\{(?:${Object.values(storybookPlaceholders).join("|")})\}`,
);

/** An imported or destructured name, as written: `Given` in `{ Given as Step }`, `{ Given: Step }`. */
const keyName = (key: ModuleExportName | PropertyKey) =>
  key.type === "Identifier"
    ? key.name
    : key.type === "Literal" && typeof key.value === "string"
      ? key.value
      : undefined;

/** The local name a binding gives (`Step` in `{ Given: Step }`, with a default value too). */
const localName = (pattern: BindingPattern) => {
  const target = pattern.type === "AssignmentPattern" ? pattern.left : pattern;
  return target.type === "Identifier" ? target.name : undefined;
};

/**
 * A Storybook step's expression in call `call`, if it's a step definition's (`Given(`, a local
 * name of one in `names`, also as `cucumber.Given(`) whose first argument is a string or a
 * template literal with one of the plugin's placeholders: its method, its value, or its text if
 * it has a substitution (`${`).
 */
const expressionOf = (
  call: CallExpression,
  code: string,
  names: Map<string, string>,
) => {
  const { callee } = call;
  const member = callee.type === "MemberExpression" && !callee.computed;
  const name =
    callee.type === "MemberExpression" && !callee.computed
      ? callee.property
      : callee;
  const [literal] = call.arguments;
  const method =
    name.type !== "Identifier"
      ? undefined
      : member
        ? definitions.has(name.name)
          ? name.name
          : undefined
        : names.get(name.name);
  if (
    method === undefined ||
    (literal?.type !== "Literal" && literal?.type !== "TemplateLiteral")
  ) {
    return undefined;
  }
  const text = code.slice(literal.start, literal.end);
  if (!placeholder.test(text)) {
    return undefined;
  }
  const [only] = literal.type === "TemplateLiteral" ? literal.quasis : [];
  const value =
    literal.type === "Literal"
      ? literal.value
      : literal.expressions.length === 0
        ? only?.value.cooked
        : undefined;
  if (typeof value === "string") {
    // Its placeholder a parameter, not text (`\{storybook:story}`: cucumber's escape).
    return hasStorybookPlaceholder(value)
      ? { start: name.start, method, source: value }
      : undefined;
  }
  return literal.type === "TemplateLiteral"
    ? { start: name.start, method, unreadable: text }
    : undefined;
};

/**
 * The Storybook steps' expressions in support file `file` (its absolute path: each place's; its
 * `code`), each at its definition's position; a file that can't be parsed: its first error alone. A
 * definition is called by its name, or by the one the file gives it as it imports or destructures
 * it, from any module (`import { Given as Step }`, `const { Given: Step } = require(…)`): the
 * file's names, its scopes aside.
 */
export const scanSupportCode = (code: string, file: string) => {
  /** Offset `offset`'s position: its line and column (1-based). */
  const lineOf = (offset: number): At => {
    const lines = code.slice(0, offset).split("\n");
    return {
      file,
      line: lines.length,
      column: (lines.at(-1)?.length ?? 0) + 1,
    };
  };
  const { program, errors } = parseSync(file, code);
  const [error] = errors;
  if (error) {
    return [
      {
        at: lineOf(error.labels[0]?.start ?? 0),
        unparsable: error.message,
      },
    ] satisfies FoundExpression[];
  }
  /** The names the file calls a definition by: each one's method. */
  const names = new Map([...definitions].map((method) => [method, method]));
  /** A local name for a definition: kept as the file names it. */
  const alias = (imported: string | undefined, local: string | undefined) => {
    if (imported !== undefined && definitions.has(imported) && local) {
      names.set(local, imported);
    }
  };
  const calls: CallExpression[] = [];
  new Visitor({
    CallExpression(call) {
      calls.push(call);
    },
    ImportSpecifier({ imported, local }) {
      alias(keyName(imported), local.name);
    },
    ObjectPattern({ properties }) {
      for (const property of properties) {
        if (property.type === "Property" && !property.computed) {
          alias(keyName(property.key), localName(property.value));
        }
      }
    },
  }).visit(program);
  return calls.flatMap((call): FoundExpression[] => {
    const expression = expressionOf(call, code, names);
    if (!expression) {
      return [];
    }
    const { start, ...value } = expression;
    return [{ at: lineOf(start), ...value }];
  });
};

/** The expressions of one support file's scan. */
type Scan = ReturnType<typeof scanSupportCode>;

/**
 * The Storybook steps of the support files' `scans`: `expressions` each one's
 * as written (watch mode: every feature links again when they're others), `match` gives each
 * Storybook step a step's `text` matches (two or more: ambiguous), and `errors` the support files
 * that can't be parsed and the expressions that can't be compiled as cucumber would (one that
 * can't be read, or uses a parameter type other than cucumber's built-in ones).
 */
export const storybookStepsOf = (scans: Scan[]) => {
  // The runtime's own registry: cucumber's types, the placeholders aliases of `{string}`.
  const registry = createParameterTypeRegistry(storybookParameterTypes);
  const errors: Located[] = [];
  /** Each Storybook step: its expression as the support code has it in Storybook, its placeholder's kind and place among its parameters. */
  const expressions: {
    place: Place;
    expression: CucumberExpression;
    kind: keyof typeof storybookPlaceholders;
    index: number;
  }[] = [];
  for (const found of scans.flat()) {
    const { at } = found;
    if ("unparsable" in found) {
      errors.push({
        message: `the support file can't be parsed (${found.unparsable})`,
        at,
      });
      continue;
    }
    if ("unreadable" in found) {
      errors.push({
        message: `the Storybook step ${found.unreadable} can't be read, write its expression as a plain string`,
        at,
      });
      continue;
    }
    const { method, source } = found;
    const names = parameterNamesOf(source);
    const used = names.filter((name) => kinds.has(name));
    if (used.length > 1) {
      errors.push({
        message: `the Storybook step "${source}" has ${String(used.length)} placeholders (${used.map((name) => `{${name}}`).join(", ")}), keep one`,
        at,
      });
      continue;
    }
    const unknown = names.filter(
      (name) => !kinds.has(name) && !registry.lookupByTypeName(name),
    );
    if (unknown.length > 0) {
      errors.push({
        message: `the Storybook step "${source}" uses ${unknown.map((name) => `{${name}}`).join(", ")}, a Storybook step can only use cucumber's built-in parameter types beside its placeholder ({string}, {int}, {word}, …)`,
        at,
      });
      continue;
    }
    const index = names.findIndex((name) => kinds.has(name));
    let expression;
    try {
      expression = new CucumberExpression(source, registry);
    } catch (error) {
      errors.push({
        // Worded as the runtime's refusal, cucumber's error its cause without its frames
        // (cucumber-expressions' own: the place is the definition's).
        message: `${method} can't be defined`,
        at,
        cause: withoutFrames(error),
      });
      continue;
    }
    expressions.push({
      place: { what: `${method}(${JSON.stringify(source)})`, position: at },
      expression,
      kind: kinds.get(names[index] ?? "") ?? "story",
      index,
    });
  }
  return {
    /** Every Storybook step's expression as written, in order: what links are made from. */
    expressions: scans
      .flat()
      .map((found) =>
        "source" in found
          ? found.source
          : "unreadable" in found
            ? found.unreadable
            : found.unparsable,
      ),
    /**
     * Where each one is, in order (`file:line:column`: a Storybook step's, a support file's that
     * can't be parsed): only a feature's error shows them.
     */
    places: scans
      .flat()
      .map(
        ({ at: { file, line, column } }) =>
          `${file}:${String(line)}:${String(column)}`,
      ),
    errors,
    /** The Storybook steps `text` matches, each with what it links. */
    match: (text: string): StepLink[] =>
      expressions.flatMap(({ place, expression, kind, index }) => {
        const args = expression.match(text);
        if (!args) {
          return [];
        }
        // Its placeholder's value: `{string}`'s, inside the quotes.
        const value = String(args[index]?.getValue(undefined) ?? "");
        return [
          {
            place,
            unmounted: kind === "storyUnmounted",
            ...(kind === "storiesFile"
              ? { storiesFile: value }
              : { exportName: value }),
          },
        ];
      }),
  };
};

/** The Storybook steps of the support files' scans (see `storybookStepsOf`). */
export type StorybookSteps = ReturnType<typeof storybookStepsOf>;
