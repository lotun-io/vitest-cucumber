// The support code functions, the root's (`Given`, `When`, …: typed by what the project registers,
// `Register`) and `defineSupport()`'s result, one set: each call recorded where the user made it, as
// an `"@lotun/vitest-cucumber"` call, the World first (`./recording.ts`, `@lotun/cucumber-runtime`).
// And the builders. `defineSupport(define)`, once per project, calls `define` with its builder at
// once: `sb({ context, world })` records the makers (the runtime's settings calls),
// `.parameterType()` one parameter type at its own call, `.extend()` an extension.
// `createExtension(define)` only keeps `define`: an extension records nothing until a project adds
// it, its builder (`eb`) then given to `define`, each of its calls recorded at its own line. Each
// extension is added once per support (by identity, the first time it's reached, depth first),
// however many extend it: a later `.extend()` of it adds nothing, its function runs once; an
// extension is marked added before its own extensions run (two extending each other don't loop).
// Its mark is a registered symbol, the same in every copy of the plugin (an extension a library made
// with another copy is still one; its builder is the adding copy's). The order of the builders'
// calls is TypeScript's alone (each method there at run time, the order nothing to the runtime).
// Anywhere.
import type {
  CreateExtension,
  DefineSupport,
  Registered,
} from "../../types/api.ts";
import {
  callError,
  callStackBelow,
  callUser,
  record,
  supportDefined,
} from "./recording.ts";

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

/** An extension's key: its function, under a symbol every copy of the plugin registers alike. */
const extensionKey = Symbol.for("@lotun/vitest-cucumber.extension");

/** An extension's function, given its builder. */
type ExtensionFunction = (eb: unknown) => unknown;

/** A value `createExtension()` made. */
const isExtension = (
  value: unknown,
): value is { [extensionKey]: ExtensionFunction } =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Record<symbol, unknown>)[extensionKey] === "function";

/**
 * Each extension's `createExtension` call's stack: where its builder's calls are if they have no
 * frame of its function's (`callUser`); none for one another copy of the plugin made.
 */
const extensionStacks = new WeakMap<object, string>();

/** A builder: a function (`sb`, `eb`), its methods returning it. */
type Builder = ((...args: unknown[]) => unknown) & Record<string, unknown>;

/** `.parameterType(name, definition)` of `builder`: one parameter type, recorded at its call. */
const parameterTypeOf = (builder: Builder) => {
  const parameterType = (name: unknown, definition: unknown) => {
    if (typeof name !== "string") {
      throw callError(
        ".parameterType's name should be a string (the name a step writes in braces: {name})",
        parameterType,
      );
    }
    if (typeof definition !== "object" || definition === null) {
      throw callError(
        `.parameterType("${name}")'s definition should be an object (its regexp, transformer, …)`,
        parameterType,
      );
    }
    record("defineParameterType", [{ ...definition, name }], parameterType, {
      label: ".parameterType",
    });
    return builder;
  };
  return parameterType;
};

/** `.extend(extension)` of `builder`: adds `extension` to the support's `added`, unless it's there. */
const extendOf = (builder: Builder, added: Set<object>) => {
  const extend = (extension: unknown) => {
    if (!isExtension(extension)) {
      throw callError(
        ".extend's argument should be an extension (createExtension's)",
        extend,
      );
    }
    if (!added.has(extension)) {
      added.add(extension);
      const made = callUser(
        extend,
        extension[extensionKey],
        extensionBuilder(added),
        extensionStacks.get(extension),
      );
      if (isThenable(made)) {
        throw callError(
          "the extension's function returned a promise, define it as it's called (synchronously)",
          extend,
        );
      }
    }
    return builder;
  };
  return extend;
};

/** `.define(code)` of `builder`: `code` given the support's functions. */
const defineOf = (builder: Builder) => {
  const define = (code: unknown) => {
    if (typeof code !== "function") {
      throw callError(
        ".define's argument should be a function (given the support's functions: Given, Before, …)",
        define,
      );
    }
    if (
      isThenable(callUser(define, code as (given: unknown) => unknown, methods))
    ) {
      throw callError(
        ".define's function returned a promise, define the steps and hooks as it's called (synchronously)",
        define,
      );
    }
    return builder;
  };
  return define;
};

/** An extension's builder (`eb`): `eb<World>()` a type alone, returning it. */
const extensionBuilder = (added: Set<object>): Builder => {
  const eb = ((...args: unknown[]) => {
    if (args.length > 0) {
      throw callError(
        "an extension's builder takes no argument, name the World it needs as its type (eb<World>())",
        eb,
      );
    }
    return eb;
  }) as Builder;
  eb.parameterType = parameterTypeOf(eb);
  eb.extend = extendOf(eb, added);
  eb.define = defineOf(eb);
  return eb;
};

/** The makers `sb` takes, each recorded as the runtime's settings call of that name. */
const makers = { context: "makeContext", world: "makeWorld" } as const;

/** `defineSupport()`'s builder (`sb`): `sb({ context, world })` records the makers, once. */
const supportBuilder = (): Builder => {
  let made = false;
  const sb = ((given: unknown) => {
    if (typeof given !== "object" || given === null) {
      throw callError(
        "defineSupport's builder should be given an object (its context and world makers)",
        sb,
      );
    }
    const unknownKey = Object.keys(given).find((key) => !(key in makers));
    if (unknownKey !== undefined) {
      throw callError(
        `defineSupport's builder has no maker ${unknownKey}, keep context and world`,
        sb,
      );
    }
    const entries = Object.entries(makers).flatMap(([key, method]) => {
      const make = (given as Record<string, unknown>)[key];
      if (make === undefined) {
        return [];
      }
      if (typeof make !== "function") {
        throw callError(`defineSupport's ${key} should be a function`, sb);
      }
      return [[key, method, make] as const];
    });
    if (made) {
      throw callError(
        "defineSupport's builder is given its makers twice, keep one call",
        sb,
      );
    }
    made = true;
    for (const [key, method, make] of entries) {
      record(method, [make], sb, { label: `defineSupport's ${key}` });
    }
    return sb;
  }) as Builder;
  sb.parameterType = parameterTypeOf(sb);
  sb.extend = extendOf(sb, new Set());
  return sb;
};

export const defineSupport = ((define?: unknown) => {
  supportDefined(defineSupport);
  if (define !== undefined) {
    if (typeof define !== "function") {
      throw callError(
        "defineSupport's argument should be a function (given its builder)",
        defineSupport,
      );
    }
    const made = callUser(
      defineSupport,
      define as (sb: unknown) => unknown,
      supportBuilder(),
    );
    if (isThenable(made)) {
      throw callError(
        "defineSupport's function returned a promise, build the support as it's called (synchronously)",
        defineSupport,
      );
    }
  }
  return Object.freeze({ ...definers });
}) as DefineSupport;

export const createExtension = ((define: unknown) => {
  if (typeof define !== "function") {
    throw callError(
      "createExtension's argument should be a function (given its builder)",
      createExtension,
    );
  }
  const extension = Object.freeze({ [extensionKey]: define });
  extensionStacks.set(extension, callStackBelow(createExtension));
  return extension;
}) as CreateExtension;
