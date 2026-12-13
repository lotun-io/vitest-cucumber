// Each convention's rules by its name (`SupportCall["convention"]`): the runtime's own two, with
// what a host changes of them, and a host's own conventions (`createRuntime`'s `conventions`).
// Anywhere.
import type {
  ConventionOverrides,
  ConventionRules,
  Conventions,
} from "../types/convention.ts";
import type { Convention } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { cucumberRules } from "./cucumber.ts";
import { vitestCucumberRules } from "./vitestCucumber.ts";

const builtIn: Record<Convention, ConventionRules> = {
  "@cucumber/cucumber": cucumberRules,
  "@lotun/vitest-cucumber": vitestCucumberRules,
};

/** Every member of a convention's rules, as an error names one. */
const members = [
  "wrapped",
  "compileTags",
  "call",
  "runHookCall",
  "stepData",
  "callback",
] as const;
const parsers = [
  "step",
  "scenarioHook",
  "stepHook",
  "runHook",
  "parameterType",
  "makeWorld",
  "makeContext",
  "defaultTimeouts",
  "parallelCanAssign",
] as const;

/**
 * `name`'s rules: the runtime's own for it, if it has them, with the members `given` has (its
 * `parseArguments` and `settings` key by key). Throws for a member neither has (a convention of the
 * host's own gives them all; `settings` none, or some: `Settings`).
 */
const rulesFor = (name: string, given: ConventionOverrides = {}) => {
  const own = Object.hasOwn(builtIn, name)
    ? builtIn[name as Convention]
    : undefined;
  const { parseArguments, settings, ...rest } = given;
  const rules: ConventionOverrides = {
    ...own,
    ...rest,
    parseArguments: { ...own?.parseArguments, ...parseArguments },
    settings: { ...own?.settings, ...settings },
  };
  const missing = [
    ...members.filter((member) => rules[member] === undefined),
    ...parsers
      .filter((parser) => rules.parseArguments?.[parser] === undefined)
      .map((parser) => `parseArguments.${parser}`),
  ];
  if (missing.length > 0) {
    throw new RuntimeError(
      `convention "${name}" has no ${missing.join(", ")}: a convention of the host's own gives every member`,
    );
  }
  return rules as ConventionRules;
};

/**
 * The rules of each convention by its name, with a host's `conventions`. A name that's none of
 * them is the runtime's error.
 */
export const conventionRules = (conventions: Conventions = {}) => {
  const rules = new Map(
    [...new Set([...Object.keys(builtIn), ...Object.keys(conventions)])].map(
      (name) => [name, rulesFor(name, conventions[name])] as const,
    ),
  );
  return (convention: string) => {
    const found = rules.get(convention);
    if (!found) {
      throw new RuntimeError(`no convention "${convention}"`);
    }
    return found;
  };
};
