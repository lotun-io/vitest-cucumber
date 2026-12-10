// Node mode's `compatibility`: what the support code says of itself in `defineSupport({
// compatibility: ["@cucumber/cucumber"] })`, read from the support files' text before anything runs
// (a worker must know before it imports them: cucumber's builder swapped before its first call,
// `../../worker/node/cucumberSupport.ts`; cucumber's `world` and `context` exports the plugin's
// before its ES entry copies them, the setup file's `../../worker/node/cucumberScope.ts`). Each
// support file's syntax tree (`oxc-parser`, Vite 8's parser: TypeScript and JSX by the file's
// extension; a comment no code; imported as a file first names `compatibility`): every call of
// `@lotun/vitest-cucumber`'s `defineSupport` (by the name its file imports it as, or on a namespace
// import: `lotun.defineSupport(`) whose options object has a `compatibility` key, its value a
// literal array of strings (`as const` and `satisfies` around it read through). What can't be read
// (another value, `defineSupport(options)`) or names a library the plugin doesn't know, or one that
// isn't installed, is the plugin's error at the call; a file that can't be parsed says nothing
// (Vite's import of it is its error). The worker checks the call against this read as it runs
// (`../../worker/support/defineSupport.ts`). A call in a file the `import` option doesn't list
// isn't read. Main only.
import type * as Oxc from "oxc-parser";
import type { CallExpression, Expression } from "oxc-parser";
import { pluginError } from "../../utils/errors.ts";

/** The plugin's package, whose `defineSupport` is read. */
const plugin = "@lotun/vitest-cucumber";

/** The libraries `compatibility` may name. */
export const compatibleLibraries = ["@cucumber/cucumber"] as const;

/** A library `compatibility` may name. */
export type CompatibleLibrary = (typeof compatibleLibraries)[number];

/** Where a call is: its file (absolute), line and column (1-based). */
interface At {
  file: string;
  line: number;
  column: number;
}

/** A `defineSupport` call's `compatibility`, read: its libraries, or its text if it can't be read. */
export type FoundCompatibility =
  { at: At; libraries: string[] } | { at: At; unreadable: string };

/** The parser, imported once, as a file first names `compatibility`. */
let parser: Promise<typeof Oxc> | undefined;

/** The `compatibility` of each `defineSupport` call in support file `file` (its text `code`). */
export const compatibilityOf = async (
  code: string,
  file: string,
): Promise<FoundCompatibility[]> => {
  if (!code.includes("compatibility")) {
    return [];
  }
  parser ??= import("oxc-parser");
  const { parseSync, Visitor } = await parser;
  const { program, errors } = parseSync(file, code);
  if (errors.length > 0) {
    return [];
  }
  /** Offset `offset`'s position. */
  const atOffset = (offset: number): At => {
    const lines = code.slice(0, offset).split("\n");
    return {
      file,
      line: lines.length,
      column: (lines.at(-1)?.length ?? 0) + 1,
    };
  };
  const text = (node: { start: number; end: number }) =>
    code.slice(node.start, node.end);
  /** The file's names for `defineSupport`, and for the plugin's namespace imports. */
  const names = new Set<string>();
  const namespaces = new Set<string>();
  const calls: CallExpression[] = [];
  new Visitor({
    ImportDeclaration(declaration) {
      if (
        declaration.source.value !== plugin ||
        declaration.importKind === "type"
      ) {
        return;
      }
      for (const specifier of declaration.specifiers) {
        if (specifier.type === "ImportNamespaceSpecifier") {
          namespaces.add(specifier.local.name);
        } else if (
          specifier.type === "ImportSpecifier" &&
          specifier.importKind !== "type" &&
          (specifier.imported.type === "Identifier"
            ? specifier.imported.name
            : specifier.imported.value) === "defineSupport"
        ) {
          names.add(specifier.local.name);
        }
      }
    },
    CallExpression(call) {
      calls.push(call);
    },
  }).visit(program);

  const isDefineSupport = ({ callee }: CallExpression) =>
    (callee.type === "Identifier" && names.has(callee.name)) ||
    (callee.type === "MemberExpression" &&
      !callee.computed &&
      callee.object.type === "Identifier" &&
      namespaces.has(callee.object.name) &&
      callee.property.name === "defineSupport");

  return calls.filter(isDefineSupport).flatMap((call): FoundCompatibility[] => {
    const at = atOffset(call.start);
    const [options] = call.arguments;
    if (!options) {
      return [];
    }
    if (options.type !== "ObjectExpression") {
      return [{ at, unreadable: text(options) }];
    }
    const property = options.properties.find(
      (option) =>
        option.type === "Property" &&
        !option.computed &&
        ((option.key.type === "Identifier" &&
          option.key.name === "compatibility") ||
          (option.key.type === "Literal" &&
            option.key.value === "compatibility")),
    );
    // None (a spread may hold one: the call's own check sees it as it runs).
    if (property?.type !== "Property") {
      return [];
    }
    let value = property.value as Expression;
    while (
      value.type === "TSAsExpression" ||
      value.type === "TSSatisfiesExpression"
    ) {
      value = value.expression;
    }
    if (value.type !== "ArrayExpression") {
      return [{ at, unreadable: text(property.value) }];
    }
    const libraries: string[] = [];
    for (const element of value.elements) {
      const literal =
        element?.type === "Literal" && typeof element.value === "string"
          ? element.value
          : element?.type === "TemplateLiteral" &&
              element.expressions.length === 0
            ? (element.quasis[0]?.value.cooked ?? undefined)
            : undefined;
      if (literal === undefined) {
        return [{ at, unreadable: text(property.value) }];
      }
      libraries.push(literal);
    }
    return [{ at, libraries }];
  });
};

/** Whether `library` is installed where the plugin finds it. */
const installed = (library: string) => {
  try {
    import.meta.resolve(library);
    return true;
  } catch {
    return false;
  }
};

/**
 * The project's `compatibility`: every library its `defineSupport` calls name (`found`, its
 * support files' in order), each once; the plugin's error at the first call that can't be read,
 * names a library the plugin doesn't know, or one that isn't installed.
 */
export const projectCompatibility = (
  found: readonly FoundCompatibility[],
): CompatibleLibrary[] => {
  const libraries = new Set<CompatibleLibrary>();
  for (const call of found) {
    if ("unreadable" in call) {
      throw pluginError(
        `defineSupport's compatibility is read before the support code runs, and ${call.unreadable} can't be: write it as a literal (compatibility: ["@cucumber/cucumber"])`,
        { position: call.at },
      );
    }
    for (const library of call.libraries) {
      if (!(compatibleLibraries as readonly string[]).includes(library)) {
        throw pluginError(
          `defineSupport's compatibility can't name ${JSON.stringify(library)}, only "@cucumber/cucumber"`,
          { position: call.at },
        );
      }
      if (!installed(library)) {
        throw pluginError(
          `defineSupport's compatibility names "${library}", which isn't installed: install it`,
          { position: call.at },
        );
      }
      libraries.add(library as CompatibleLibrary);
    }
  }
  return [...libraries];
};
