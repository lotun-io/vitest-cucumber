// The settings calls' arguments read and checked (`ConventionRules["parseArguments"]`' `makeWorld`,
// `makeContext`, `defaultTimeouts`, `parallelCanAssign`): what each convention takes of them, and
// the refusal of one it doesn't (`<method> isn't supported`). A wrong call throws the user's error
// (`runtimeUserError`). Cucumber's builder checks none of its settings calls; these are the
// runtime's own checks. Anywhere.
import { worldMaker, type WorldOptions } from "../cucumber/world.ts";
import type {
  ContextFactory,
  ParallelCanAssign,
  WorldFactory,
} from "../types/supportCode.ts";
import { runtimeUserError } from "../utils/errors.ts";

/** A settings call its convention doesn't take. */
export const unsupported = (method: string): never => {
  throw runtimeUserError(`${method} isn't supported`);
};

/** A call's one function. */
const functionOf = (method: string, [fn]: unknown[]) => {
  if (typeof fn !== "function") {
    throw runtimeUserError(`${method}'s first argument should be a function`);
  }
  return fn;
};

/** `makeWorld(fn)`: the World made by `fn`; `setWorldConstructor` refused. */
export const makeWorldArguments = (method: string, args: unknown[]) =>
  method === "makeWorld"
    ? { makeWorld: functionOf(method, args) as WorldFactory }
    : unsupported(method);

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

/** `makeContext(fn)`: the run's context made by `fn`. */
export const makeContextArguments = (method: string, args: unknown[]) => ({
  makeContext: functionOf(method, args) as ContextFactory,
});

/** `setDefaultTimeout(milliseconds)`: one number for steps and hooks, as cucumber's. */
export const defaultTimeoutArguments = (
  method: string,
  [milliseconds]: unknown[],
) => {
  if (typeof milliseconds !== "number") {
    throw runtimeUserError(
      `${method}'s first argument should be a number of milliseconds`,
    );
  }
  return { defaultTimeouts: { test: milliseconds, hook: milliseconds } };
};

/** `setParallelCanAssign(fn)`: the function, kept. */
export const parallelCanAssignArguments = (
  method: string,
  args: unknown[],
) => ({ parallelCanAssign: functionOf(method, args) as ParallelCanAssign });
