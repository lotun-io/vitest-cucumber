// The support code methods, the root's (`Given`, `When`, …: typed by what the project registers,
// `Register`) and `defineSupport`'s, one set: each call recorded where the user made it, as an
// `"@lotun/vitest-cucumber"` call, the World first (`./recording.ts`, `@lotun/cucumber-runtime`).
// `defineSupport`, once per project: records the run's context's function and the World's (each if
// it's given one) and the parameter types, and gives the methods typed by them. `defineParameterTypes`: a step package's
// parameter types, as written. Anywhere.
import type {
  Arguments,
  DefinedParameterTypes,
  ParameterTypeDefinition,
  Registered,
  SupportOf,
  SupportOptions,
} from "../../types/api.ts";
import { callError, record, supportDefined } from "./recording.ts";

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
