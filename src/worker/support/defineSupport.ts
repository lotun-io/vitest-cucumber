// The support code methods, the root's (`Given`, `When`, …: typed by what the project registers,
// `Register`) and `defineSupport()`'s, one set: each call recorded where the user made it, as an
// `"@lotun/vitest-cucumber"` call, the World first (`./recording.ts`, `@lotun/cucumber-runtime`).
// `defineSupport()`, once per project, a chain: `.context()` records the run's context's
// function, `.world()` the World's (each as the runtime's settings call), `.extend()` parameter
// types and calls a function defining steps. Their order is TypeScript's alone (each method there
// at run time, the order nothing to the runtime); `.context()` or `.world()` twice is refused (the
// runtime would keep the last, the first never called). Anywhere.
import type {
  ParameterTypeDefinition,
  Registered,
  SupportBeforeContext,
} from "../../types/api.ts";
import { callError, record, supportDefined } from "./recording.ts";

/** A support code method: each call recorded below it (where the user called it). */
const definer = (method: string) => {
  const define = (...args: unknown[]) => {
    record(method, args, define);
  };
  return define;
};

/** The support code methods, the root's and `defineSupport()`'s (one set: each records). */
const definers = {
  Given: definer("Given"),
  When: definer("When"),
  Then: definer("Then"),
  Before: definer("Before"),
  After: definer("After"),
  BeforeStep: definer("BeforeStep"),
  AfterStep: definer("AfterStep"),
  BeforeAll: definer("BeforeAll"),
  AfterAll: definer("AfterAll"),
};
const methods = definers as unknown as Registered;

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

/** A value whose `then` is a function: a promise, or any thenable. */
const isThenable = (value: unknown) =>
  (typeof value === "object" || typeof value === "function") &&
  value !== null &&
  "then" in value &&
  typeof value.then === "function";

export const defineSupport = (): SupportBeforeContext => {
  supportDefined(defineSupport);
  /**
   * `.context()` or `.world()`: records its function as the runtime's settings call `method`, once
   * (a second, its error: the runtime would keep the last).
   */
  const maker = (
    call: "context" | "world",
    method: "makeContext" | "makeWorld",
  ) => {
    let called = false;
    const make = (made: unknown) => {
      if (typeof made !== "function") {
        throw callError(
          `defineSupport().${call}'s argument should be a function`,
          make,
        );
      }
      if (called) {
        throw callError(
          `defineSupport().${call} is called twice, keep one`,
          make,
        );
      }
      called = true;
      record(method, [made], make, { label: `defineSupport().${call}` });
      return support;
    };
    return make;
  };
  const extend = (extension: unknown) => {
    if (typeof extension !== "object" || extension === null) {
      throw callError(
        "defineSupport().extend's argument should be an object (its parameterTypes and steps)",
        extend,
      );
    }
    const { parameterTypes = {}, steps } = extension as {
      parameterTypes?: unknown;
      steps?: unknown;
    };
    if (typeof parameterTypes !== "object" || parameterTypes === null) {
      throw callError(
        "defineSupport().extend's parameterTypes should be an object (each parameter type by its name)",
        extend,
      );
    }
    if (steps !== undefined && typeof steps !== "function") {
      throw callError(
        "defineSupport().extend's steps should be a function (given the support, defining its steps)",
        extend,
      );
    }
    for (const [name, definition] of Object.entries(
      parameterTypes as Record<string, ParameterTypeDefinition<never, unknown>>,
    )) {
      record("defineParameterType", [{ ...definition, name }], extend, {
        label: "defineSupport().extend",
      });
    }
    if (steps && isThenable((steps as (given: unknown) => unknown)(methods))) {
      throw callError(
        "defineSupport().extend's steps returned a promise, define the steps as it's called (synchronously)",
        extend,
      );
    }
    return support;
  };
  const support = {
    ...definers,
    context: maker("context", "makeContext"),
    world: maker("world", "makeWorld"),
    extend,
  };
  return support as unknown as SupportBeforeContext;
};
