// The support code functions, the root's (`Given`, `When`, …: typed by what the project registers,
// `Register`) and `defineSupport()`'s result, one set: each call recorded where the user made it, as
// an `"@lotun/vitest-cucumber"` call of the support's own (`./recording.ts`,
// `@lotun/cucumber-runtime`). And the builder, one for `defineSupport` and `createExtension`, in
// the types' stages (`../../types/api.ts`): each stage an object with that stage's methods alone,
// so what the types take away isn't there at run time either. `defineSupport(define)`, once per
// project, calls `define` with the builder at once; `createExtension(define)` only keeps `define`:
// an extension records nothing until a project's support reaches it by an `.extend()`, its builder
// then given to `define`. Each call is recorded at its own line, on its builder
// (`SupportCall["builder"]`: the extension, the value `createExtension` made; none the support's):
// `.extend({ name: extension, … })` an `extend(extension, name)` call per name, in the object's
// order (a name once per builder; an array index refused: JavaScript lists those first, out of the
// written order), each extension's own calls after its own; `.context()` and `.world()` its
// builder's `makeContext` and `makeWorld`, each
// with its options (`{ timeout }`) if given; `.timeouts()`, the support's alone, no call of the
// runtime's: the recording's (`Recorded["timeouts"]`: the host gives each run its limits); each of
// the three once per builder (a second call's error a list of both);
// `.parameterType()` a parameter type; `.define()`'s functions its steps and hooks. Each extension's
// function runs once per support (by identity, the first time it's reached, depth first), however
// many extend it; an extension is marked added before its own extensions run (two extending each
// other don't loop). Its mark is a registered symbol, the same in every copy of the plugin (an
// extension a library made with another copy is still one; its builder is the adding copy's).
// Anywhere.
import { readTimeout } from "@lotun/cucumber-runtime";
import type {
  CreateExtension,
  DefaultTimeouts,
  DefineSupport,
  Registered,
} from "../../types/api.ts";
import { placeError, pluginErrors } from "../../utils/errors.ts";
import { extensionKey } from "../../utils/names.ts";
import {
  callError,
  callStackBelow,
  callUser,
  record,
  recordTimeouts,
  supportDefined,
} from "./recording.ts";

/** The support code methods. */
const methodNames = [
  "Given",
  "When",
  "Then",
  "Before",
  "After",
  "BeforeStep",
  "AfterStep",
  "BeforeAll",
  "AfterAll",
] as const;

/** The support code methods of `builder` (none: the support's): each call recorded below it. */
const definersOf = (builder: object | undefined) =>
  Object.fromEntries(
    methodNames.map((method) => {
      const define = (...args: unknown[]) => {
        record(method, args, define, { builder });
      };
      return [method, define];
    }),
  ) as Record<(typeof methodNames)[number], (...args: unknown[]) => void>;

/** The support's own methods, the root's and `defineSupport()`'s (one set: each records). */
const definers = definersOf(undefined);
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

/** An extension's function, given its builder. */
type ExtensionFunction = (eb: unknown) => unknown;

/** A value `createExtension()` made. */
interface Extended {
  [extensionKey]: ExtensionFunction;
}
const isExtension = (value: unknown): value is Extended =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Record<symbol, unknown>)[extensionKey] === "function";

/**
 * Each extension's `createExtension` call's stack: where its builder's calls are if they have no
 * frame of its function's (`callUser`); none for one another copy of the plugin made.
 */
const extensionStacks = new WeakMap<object, string>();

/**
 * Whether `key` is an array index (ECMAScript's: its `ToUint32` written back, below `2 ** 32 - 1`),
 * which an object lists before its other keys whatever their order.
 */
const isArrayIndex = (key: string) => {
  const index = Number(key) >>> 0;
  return String(index) === key && index !== 2 ** 32 - 1;
};

/**
 * A `timeout` as written (the runtime's `readTimeout`, its definitions' own), a wrong one the call's
 * error, in the builder's method's own words (`what`; the runtime's name the call it's recorded as).
 */
const timeoutWritten = (
  timeout: unknown,
  what: string,
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
) =>
  readTimeout(timeout, (expected) => callError(`${what} ${expected}`, below));

/** `options`' `timeout`, `label`'s own, checked where it's called. */
const checkTimeout = (
  options: { timeout?: unknown },
  label: string,
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  below: Function,
) => {
  timeoutWritten(options.timeout, `${label}'s timeout option`, below);
};

/** What `.timeouts()` takes. */
const timeoutNames = ["step", "hook", "globalHook"];

/**
 * The builder of `builder` (an extension; none, the support), in its stages: each stage an object
 * with its methods alone, each method recording its call on `builder` and returning its next stage.
 * `added`: the support's extensions added so far, every builder's of one support.
 */
const builderOf = (builder: object | undefined, added: Set<object>) => {
  /** The names this builder gave (`.extend()`'s keys): each once. */
  const names = new Set<string>();
  /** Where each method that's called once was called (its stack). */
  const called = new Map<string, string>();
  /**
   * Refuses a second call of `.name` on this builder, listing both: its stages leave it out, but a kept
   * builder (`sb` itself) still has it, for the types too.
   */
  // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
  const once = (name: string, below: Function) => {
    const stack = callStackBelow(below);
    const first = called.get(name);
    if (first !== undefined) {
      throw pluginErrors(
        `${name} is called twice, keep one`,
        [first, stack].map((place) => placeError({ what: name, stack: place })),
      );
    }
    called.set(name, stack);
  };
  /**
   * `.extend({ name: extension, … })`: an `extend` call per name, each extension's own calls where
   * it's first reached.
   */
  const extend = (extensions: unknown) => {
    if (
      typeof extensions !== "object" ||
      extensions === null ||
      Array.isArray(extensions) ||
      isExtension(extensions)
    ) {
      throw callError(
        "extend's argument should be its extensions by name (an object: .extend({ shop }))",
        extend,
      );
    }
    if (Object.getOwnPropertySymbols(extensions).length > 0) {
      throw callError(
        "extend's names should be strings, name each extension by a string key",
        extend,
      );
    }
    const named = Object.entries(extensions);
    for (const [name, extension] of named) {
      if (isArrayIndex(name)) {
        throw callError(
          `extend's name "${name}" is an array index (JavaScript lists those first, not in their written order), give it another name`,
          extend,
        );
      }
      if (names.has(name)) {
        throw callError(
          `extend's name "${name}" is this builder's already, give each extension its own name`,
          extend,
        );
      }
      if (!isExtension(extension)) {
        throw callError(
          `extend's "${name}" should be an extension made with createExtension()`,
          extend,
        );
      }
    }
    for (const [name, extension] of named as [string, Extended][]) {
      names.add(name);
      record("extend", [extension, name], extend, {
        builder,
      });
      if (!added.has(extension)) {
        added.add(extension);
        const made = callUser(
          extend,
          extension[extensionKey],
          builderOf(extension, added),
          extensionStacks.get(extension),
        );
        if (isThenable(made)) {
          throw callError(
            `the extension "${name}"'s function returned a promise, build it as it's called (synchronously)`,
            extend,
          );
        }
      }
    }
    return extendStage;
  };
  /** `.timeouts({ step, hook, globalHook })`: the project's defaults. */
  const timeouts = (defaults: unknown) => {
    if (typeof defaults !== "object" || defaults === null) {
      throw callError(
        "timeouts' argument should be an object ({ step, hook, globalHook })",
        timeouts,
      );
    }
    const written = Object.entries(defaults).map(([name, value]) => {
      if (!timeoutNames.includes(name)) {
        throw callError(
          `timeouts has no "${name}", give it step, hook or globalHook`,
          timeouts,
        );
      }
      return [name, timeoutWritten(value, `timeouts' ${name}`, timeouts)];
    });
    once("timeouts", timeouts);
    recordTimeouts(Object.fromEntries(written) as DefaultTimeouts, timeouts);
    return makersStage;
  };
  /**
   * A maker's method (`.context`, `.world`): `(make)` or `({ timeout }, make)`, recorded as
   * `method`'s call.
   */
  const maker = (name: "context" | "world", method: string) => {
    const make = (...args: unknown[]) => {
      const [first, second] = args;
      if (typeof first !== "function") {
        if (typeof first !== "object" || first === null) {
          throw callError(
            `${name}'s first argument should be its options (an object) or its maker (a function)`,
            make,
          );
        }
        checkTimeout(first, name, make);
        if (typeof second !== "function") {
          throw callError(
            `${name}'s second argument should be its maker (a function)`,
            make,
          );
        }
      }
      once(name, make);
      record(method, args, make, { label: name, builder });
      return name === "context" ? contextStage : typesStage;
    };
    return make;
  };
  const context = maker("context", "makeContext");
  const world = maker("world", "makeWorld");
  /**
   * `.parameterType(name, options, transformer)`: one parameter type, recorded at its call as the
   * runtime takes it (one object).
   */
  const parameterType = (
    name: unknown,
    options: unknown,
    transformer?: unknown,
  ) => {
    if (typeof name !== "string") {
      throw callError(
        "parameterType's name should be a string (the name a step writes in braces: {name})",
        parameterType,
      );
    }
    if (typeof options !== "object" || options === null) {
      throw callError(
        `parameterType("${name}")'s options should be an object (its regexp, timeout, …)`,
        parameterType,
      );
    }
    if (transformer !== undefined && typeof transformer !== "function") {
      throw callError(
        `parameterType("${name}")'s third argument should be its transformer (a function)`,
        parameterType,
      );
    }
    checkTimeout(options, `parameterType("${name}")`, parameterType);
    record(
      "defineParameterType",
      [{ ...options, transformer, name }],
      parameterType,
      { label: "parameterType", builder },
    );
    return typesStage;
  };
  /** `.define(code)`: `code` given the builder's functions. */
  const own = builder ? definersOf(builder) : definers;
  const define = (code: unknown) => {
    if (typeof code !== "function") {
      throw callError(
        "define's argument should be a function (given the builder's functions: Given, Before, …)",
        define,
      );
    }
    if (
      isThenable(callUser(define, code as (given: unknown) => unknown, own))
    ) {
      throw callError(
        "define's function returned a promise, define the steps and hooks as it's called (synchronously)",
        define,
      );
    }
    return defineStage;
  };
  const defineStage = Object.freeze({ define });
  const typesStage = Object.freeze({ parameterType, define });
  const contextStage = Object.freeze({ world, parameterType, define });
  const makersStage = Object.freeze({ context, ...contextStage });
  const extendStage = Object.freeze({
    extend,
    ...(!builder && { timeouts }),
    ...makersStage,
  });
  return extendStage;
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
      builderOf(undefined, new Set()),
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
