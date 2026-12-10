// The support code methods, the root's (`Given`, `When`, …: typed by what the project registers,
// `Register`) and `defineSupport`'s, one set: each call recorded where the user made it, as an
// `"@lotun"` call, the World first (`./recording.ts`, `@lotun/cucumber-runtime`).
// `defineSupport`, once per project: records the run's context's function and the World's (each if
// it's given one) and the parameter types, and gives the methods typed by them. Its `compatibility`
// is read by main before the support code runs (node mode: `../../core/support/compatibility.ts`),
// so at the call it's only checked against that read: another value (built as the code runs, or a
// call in a file main didn't read) is the plugin's error at the call. `defineParameterTypes`: a step package's
// parameter types, as written. Anywhere.
import type {
  Arguments,
  DefinedParameterTypes,
  ParameterTypeDefinition,
  Registered,
  SupportOf,
  SupportOptions,
} from "../../types/api.ts";
import {
  callError,
  record,
  recordedCompatibility,
  supportDefined,
} from "./recording.ts";

/** Whether two lists of libraries name the same ones. */
const sameLibraries = (a: readonly unknown[], b: readonly string[]) =>
  a.length === b.length && a.every((library) => b.includes(library as string));

/** A support code method: each call recorded below it (where the user called it). */
const definer = (method: string) => {
  const define = (...args: unknown[]) => {
    record(method, args, define);
  };
  return define;
};

/** The support code methods, the root's and every `defineSupport`'s (one set: each records). */
const methods = {
  Given: definer("Given"),
  When: definer("When"),
  Then: definer("Then"),
  Before: definer("Before"),
  After: definer("After"),
  BeforeStep: definer("BeforeStep"),
  AfterStep: definer("AfterStep"),
  BeforeAll: definer("BeforeAll"),
  AfterAll: definer("AfterAll"),
} as unknown as Registered;

// Each typed as `Registered`'s, written out: the declarations keep the reference, resolved in the
// project's program (its `Register`). Destructured, the build wrote the types resolved as it
// built them, `Register` empty there: every World `unknown` in the packed package.
export const Given: Registered["Given"] = methods.Given;
export const When: Registered["When"] = methods.When;
export const Then: Registered["Then"] = methods.Then;
export const Before: Registered["Before"] = methods.Before;
export const After: Registered["After"] = methods.After;
export const BeforeStep: Registered["BeforeStep"] = methods.BeforeStep;
export const AfterStep: Registered["AfterStep"] = methods.AfterStep;
export const BeforeAll: Registered["BeforeAll"] = methods.BeforeAll;
export const AfterAll: Registered["AfterAll"] = methods.AfterAll;

export const defineSupport = <
  Parameters = unknown,
  C = undefined,
  W = undefined,
  P = Record<never, never>,
>(
  options: SupportOptions<Parameters, C, W, P> = {},
): SupportOf<Awaited<W>, Arguments<P>, Awaited<C>> => {
  supportDefined(defineSupport);
  const read = recordedCompatibility();
  const { compatibility } = options;
  if (
    read !== undefined &&
    compatibility !== undefined &&
    !(Array.isArray(compatibility) && sameLibraries(compatibility, read))
  ) {
    throw callError(
      `defineSupport's compatibility is read before the support code runs: write it as a literal (compatibility: ["@cucumber/cucumber"]) in a support file the "import" option lists`,
      defineSupport,
    );
  }
  // Without its function nothing is recorded: the runtime's `undefined` (cucumber's, with
  // `compatibility`), typed so.
  for (const name of ["context", "world"] as const) {
    const make: unknown = options[name];
    if (make === undefined) {
      continue;
    }
    if (typeof make !== "function") {
      throw callError(
        `defineSupport's ${name} should be a function`,
        defineSupport,
      );
    }
    record(name, [make], defineSupport, {
      label: `defineSupport's ${name}`,
    });
  }
  for (const [name, definition] of Object.entries(
    (options.parameterTypes ?? {}) as Record<
      string,
      ParameterTypeDefinition<never, unknown>
    >,
  )) {
    record("defineParameterType", [{ ...definition, name }], defineSupport);
  }
  return methods as unknown as SupportOf<Awaited<W>, Arguments<P>, Awaited<C>>;
};

/** A step package's parameter types: each transformer's World is what it annotates. */
export const defineParameterTypes = <
  const D extends Record<string, ParameterTypeDefinition<never, unknown>>,
>(
  definitions: D,
) => definitions as unknown as DefinedParameterTypes<D>;
