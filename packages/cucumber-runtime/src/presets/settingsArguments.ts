// The makers' and the settings calls' arguments read and checked (`ConventionRules["parseArguments"]`' `makeWorld`,
// `makeContext`, `timeouts`, `parallelCanAssign`): what each convention takes of them, and
// the refusal of one it doesn't (`<method> isn't supported`). A wrong call throws the user's error
// (`RuntimeError`). Cucumber's builder checks none of its settings calls; these are the
// runtime's own checks. Anywhere.
import { worldMaker, type WorldOptions } from "../cucumber/world.ts";
import type {
  ContextFactory,
  ParallelCanAssign,
  WorldFactory,
} from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { makerArguments } from "../utils/ownTimeout.ts";
import { cucumberTimeout } from "./cucumberArguments.ts";

/** A settings call its convention doesn't take. */
export const unsupported = (method: string): never => {
  throw new RuntimeError(`${method} isn't supported`, { kind: "user" });
};

/** A call's one function. */
const functionOf = (method: string, [fn]: unknown[]) => {
  if (typeof fn !== "function") {
    throw new RuntimeError(`${method}'s first argument should be a function`, {
      kind: "user",
    });
  }
  return fn;
};

/** `makeWorld(make)`, `makeWorld({ timeout }, make)`; `setWorldConstructor` refused. */
export const makeWorldArguments = (method: string, args: unknown[]) => {
  if (method !== "makeWorld") {
    return unsupported(method);
  }
  const { make, timeout } = makerArguments(method, args);
  return { makeWorld: make as WorldFactory, timeout };
};

/**
 * `setWorldConstructor(Class)`: the World made of `Class` as cucumber makes it (`worldMaker`);
 * `makeWorld` refused.
 */
export const worldConstructorArguments = (method: string, args: unknown[]) =>
  method === "setWorldConstructor"
    ? {
        makeWorld: worldMaker(
          functionOf(method, args) as new (options: WorldOptions) => unknown,
        ),
      }
    : unsupported(method);

/** `makeContext(make)`, `makeContext({ timeout }, make)`: the run's context's maker. */
export const makeContextArguments = (method: string, args: unknown[]) => {
  const { make, timeout } = makerArguments(method, args);
  return { makeContext: make as ContextFactory, timeout };
};

/** `setDefaultTimeout(milliseconds)`: one number for steps and hooks, as cucumber's. */
export const defaultTimeoutArguments = (
  method: string,
  [milliseconds]: unknown[],
) => {
  if (typeof milliseconds !== "number") {
    throw new RuntimeError(
      `${method}'s first argument should be a number of milliseconds`,
      { kind: "user" },
    );
  }
  const timeout = cucumberTimeout(milliseconds);
  return { timeouts: { hook: timeout, globalHook: timeout, step: timeout } };
};

/** `setParallelCanAssign(fn)`: the function, kept. */
export const parallelCanAssignArguments = (
  method: string,
  args: unknown[],
) => ({ parallelCanAssign: functionOf(method, args) as ParallelCanAssign });
