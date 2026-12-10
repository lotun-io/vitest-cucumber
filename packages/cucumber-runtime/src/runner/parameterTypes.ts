// A host's own parameter types, as built-in as cucumber's (`{int}`, `{string}`, …): defined on the
// registry as it's made, before any support code, with no parameter type message; the support
// code's steps use them as any built-in type, and its own `defineParameterType` can't take their
// names. Each one is `@cucumber/core`'s `NewParameterType` without a `sourceReference` (it has no
// place in the support code; core's defaults: `useForSnippets` `true`, `preferForRegexpMatch`
// `false`). Another name for a built-in type is its options (`builtInParameterType`), renamed:
// Storybook's hosts' placeholders are `{string}`'s. A host's own mistake (a name cucumber refuses,
// a built-in type cucumber hasn't) is a bug: a `RuntimeError`. Anywhere.
import type { NewParameterType } from "@cucumber/core";
import {
  ParameterType,
  ParameterTypeRegistry,
} from "@cucumber/cucumber-expressions";
import { RuntimeError } from "../utils/errors.ts";

/** A host's own parameter type: core's, without a place in the support code (it has none). */
export type HostParameterType = Omit<NewParameterType, "sourceReference">;

/**
 * Cucumber's built-in parameter type `name` (`"string"`, `"int"`, …) as a host's: its patterns, its
 * transform, its use for snippets and preference, to define again under another name.
 */
export const builtInParameterType = (name: string): HostParameterType => {
  const type = new ParameterTypeRegistry().lookupByTypeName(name);
  if (!type?.builtin) {
    throw new RuntimeError(
      `{${name}} isn't one of cucumber's built-in parameter types`,
    );
  }
  return {
    name,
    regexp: type.regexpStrings,
    transformer(this: unknown, ...groups: string[]) {
      return type.transform(this, groups) as unknown;
    },
    useForSnippets: type.useForSnippets ?? true,
    preferForRegexpMatch: type.preferForRegexpMatch ?? false,
  };
};

/** A parameter type registry: cucumber's built-in types, then the host's `parameterTypes`, in order. */
export const createParameterTypeRegistry = (
  parameterTypes: readonly HostParameterType[] = [],
) => {
  const registry = new ParameterTypeRegistry();
  for (const {
    name,
    regexp,
    transformer,
    useForSnippets = true,
    preferForRegexpMatch = false,
  } of parameterTypes) {
    try {
      registry.defineParameterType(
        new ParameterType(
          name,
          regexp,
          null,
          transformer,
          useForSnippets,
          preferForRegexpMatch,
          true,
        ),
      );
    } catch (error) {
      throw new RuntimeError(
        `the host's parameter type {${name}} can't be defined`,
        { cause: error },
      );
    }
  }
  return registry;
};
