import { AsyncLocalStorage } from "node:async_hooks";
import { describe, expect, test } from "vitest";
import { asyncScope, variableScope } from "../scope.ts";

describe("plain variables", () => {
  test("a test case's World until it ends; a hook's context while it runs", async () => {
    const scope = variableScope();
    const world = {};
    const context = {};
    expect(
      await scope.withWorld(world, () => Promise.resolve(scope.world())),
    ).toBe(world);
    // Kept between its steps and hooks, until the test case ends.
    expect(scope.world()).toBe(world);
    scope.endTestCase();
    expect(scope.world()).toBeUndefined();
    expect(
      await scope.withContext(context, () => Promise.resolve(scope.context())),
    ).toBe(context);
    expect(scope.context()).toBeUndefined();
  });

  test("one for each runtime: nothing shared", async () => {
    const one = variableScope();
    const other = variableScope();
    await one.withWorld({}, () => Promise.resolve());
    expect(other.world()).toBeUndefined();
  });
});

test("async context: code still running sees its own World, not the next test case's", async () => {
  const scope = asyncScope(AsyncLocalStorage);
  const first = { name: "first" };
  const second = { name: "second" };
  const { promise: later, resolve: resume } = Promise.withResolvers<unknown>();
  const seen: unknown[] = [];
  const running = scope.withWorld(first, async () => {
    await later;
    seen.push(scope.world());
  });
  await scope.withWorld(second, () => {
    seen.push(scope.world());
    return Promise.resolve();
  });
  resume(undefined);
  await running;
  expect(seen).toEqual([second, first]);
  expect(scope.world()).toBeUndefined();
});
