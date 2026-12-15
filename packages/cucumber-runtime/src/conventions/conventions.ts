// Each convention's rules by its name (`SupportCall["convention"]`): the runtime's own two, with
// what a host changes of them (`createRuntime`'s `conventionOverrides`), and a host's own, as it
// gives them (`conventions`). A host's change replaces a convention's members key by key,
// `parseArguments` and `settings` key by key, a key given `undefined` none (it can't take away a
// member); a host's reader is given the one it replaces as its `parse`. Anywhere.
import type {
  ConventionOverrides,
  ConventionOverridesByName,
  ConventionRules,
  Conventions,
} from "../types/convention.ts";
import type { Convention } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { cucumberConvention } from "./cucumber.ts";
import { vitestCucumberConvention } from "./vitestCucumber.ts";

const builtIn: Record<Convention, ConventionRules> = {
  "@cucumber/cucumber": cucumberConvention,
  "@lotun/vitest-cucumber": vitestCucumberConvention,
};

/** `object` without its keys given `undefined`. */
const defined = <T extends object>(object: T | undefined): Partial<T> =>
  Object.fromEntries(
    Object.entries(object ?? {}).filter(([, value]) => value !== undefined),
  ) as Partial<T>;

/** A reader, as `readers` (`ConventionRules["parseArguments"]`) has each. */
type Reader = (method: string, args: unknown[]) => unknown;
/** A host's reader, as `ParseOverrides` has each: the convention's own reader given as `parse`. */
type OverrideReader = (
  method: string,
  args: unknown[],
  parse: () => unknown,
) => unknown;

/** `readers` with a host's `overrides`, each given the reader it replaces as its `parse`. */
const overriddenReaders = (
  readers: ConventionRules["parseArguments"],
  overrides: ConventionOverrides["parseArguments"],
): ConventionRules["parseArguments"] => {
  const byName: Record<string, Reader> = { ...readers };
  for (const [name, override] of Object.entries(defined(overrides))) {
    const own = byName[name];
    if (!own) {
      throw new RuntimeError(`no reader parseArguments.${name}`);
    }
    byName[name] = (method, args) =>
      (override as OverrideReader)(method, args, () => own(method, args));
  }
  return byName as unknown as ConventionRules["parseArguments"];
};

/**
 * `rules` with `overrides` applied: key by key, `parseArguments` and `settings` key by key (a
 * host's reader given the convention's own as `parse`).
 */
const applied = (
  rules: ConventionRules,
  { parseArguments, settings, ...rest }: ConventionOverrides = {},
): ConventionRules => ({
  ...rules,
  ...defined(rest),
  parseArguments: overriddenReaders(rules.parseArguments, parseArguments),
  settings: { ...rules.settings, ...defined(settings) },
});

/**
 * The rules of each convention by its name: the runtime's own with a host's `overrides`, and a
 * host's own `conventions`. A host's convention under one of the runtime's names, an override of
 * none of them, and a name that's no convention are the runtime's errors.
 */
export const conventionRules = (
  conventions: Conventions = {},
  overrides: ConventionOverridesByName = {},
) => {
  for (const name of Object.keys(conventions)) {
    if (Object.hasOwn(builtIn, name)) {
      throw new RuntimeError(
        `the convention "${name}" is the runtime's: change it by conventionOverrides`,
      );
    }
  }
  for (const name of Object.keys(overrides)) {
    if (!Object.hasOwn(builtIn, name)) {
      throw new RuntimeError(
        `conventionOverrides change the runtime's conventions, "${name}" is none of them`,
      );
    }
  }
  const rules = new Map<string, ConventionRules>([
    ...Object.entries(builtIn).map(
      ([name, own]) =>
        [name, applied(own, overrides[name as Convention])] as const,
    ),
    ...Object.entries(conventions),
  ]);
  return (convention: string) => {
    const found = rules.get(convention);
    if (!found) {
      throw new RuntimeError(`no convention "${convention}"`);
    }
    return found;
  };
};
