// Where the runtime keeps the running test case's World and BeforeAll or AfterAll hook's context
// while their code runs: what a host's `world` and `context` read (cucumber's exports of those
// names; the runtime has no such exports of its own: a host makes them on the scope it gives,
// `RuntimeEnvironment["scope"]`). Two kinds. Anywhere.
import type { Scope } from "../types/runtimeEnvironment.ts";

/**
 * A scope of plain variables, in any environment: a timed-out step that keeps running sees the next
 * test case's World. A test case's World stays until it ends (its hooks and steps in turn). The
 * default.
 */
export const variableScope = (): Scope => {
  let world: unknown;
  let context: object | undefined;
  return {
    world: () => world,
    context: () => context,
    withWorld: (current, run) => {
      world = current;
      return run();
    },
    withContext: async (current, run) => {
      context = current;
      try {
        return await run();
      } finally {
        context = undefined;
      }
    },
    endTestCase: () => {
      world = undefined;
    },
  };
};

/** An async context's store, as `AsyncLocalStorage` has one (Node's `node:async_hooks`, Deno, Bun). */
interface AsyncStore<T> {
  run<R>(store: T, callback: () => R): R;
  getStore(): T | undefined;
}

/**
 * A scope on async context, as cucumber keeps its own (a timed-out step that keeps running still sees
 * its own World): its stores made by `Storage`, the host's `AsyncLocalStorage` (the runtime imports
 * no `node:*` module: a host that has one passes it).
 */
export const asyncScope = (Storage: new <T>() => AsyncStore<T>): Scope => {
  const worlds = new Storage<unknown>();
  const contexts = new Storage<object>();
  return {
    world: () => worlds.getStore(),
    context: () => contexts.getStore(),
    withWorld: (world, run) => worlds.run(world, run),
    withContext: (context, run) => contexts.run(context, run),
    endTestCase: () => undefined,
  };
};
