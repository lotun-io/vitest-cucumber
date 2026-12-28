// A run's limits (`../limits.ts`), of Vitest's config and the project's `.timeouts()`; a scenario's
// test timeout found as Vitest finds a test's (its own `task.timeout`, for the cases a feature has: a
// Vitest that changes its rule fails here); a `timeout` that's a tag's name.
import { describe, expect, test, vi } from "vitest";
import { pluginConventions } from "../../platform/conventions.ts";
import {
  globalTimeouts,
  readVitestConfig,
  scenarioTimeouts,
  tagsTimeout,
  withTagTimeouts,
} from "../limits.ts";
import { keepVitestRunner } from "../vitestRunner.ts";

keepVitestRunner();
const tags = [
  { name: "@slow", timeout: 20_000 },
  { name: "@slower", timeout: 30_000 },
  { name: "@first", timeout: 10_000, priority: 1 },
  { name: "@second", timeout: 40_000, priority: 2 },
  { name: "@zero", timeout: 0 },
  { name: "@plain" },
];
// Vitest's own tags too (undocumented: `tags` isn't among what `setConfig` takes).
vi.setConfig({ testTimeout: 7_000, hookTimeout: 3_000, tags } as never);

describe("a test's timeout by its tags is Vitest's own", () => {
  const cases = [
    [],
    ["@slow"],
    ["@plain"],
    ["@slow", "@slower"],
    ["@slower", "@slow"],
    ["@slow", "@first"],
    ["@first", "@slow"],
    ["@first", "@second"],
    ["@second", "@first"],
    ["@slow", "@plain"],
    ["@plain", "@first", "@slower"],
  ];
  for (const own of cases) {
    test(`${own.join(" ")} `, { tags: own }, ({ task }) => {
      expect(tagsTimeout(task.tags ?? [], tags) ?? 7_000).toBe(task.timeout);
    });
  }
  describe("a suite's", { tags: ["@slower"] }, () => {
    test("inherited", { tags: ["@slow"] }, ({ task }) => {
      expect(task.tags).toEqual(["@slower", "@slow"]);
      expect(tagsTimeout(task.tags ?? [], tags)).toBe(task.timeout);
    });
  });
});

test("without `.timeouts()`: Vitest's `hookTimeout` each hook, the steps sharing its test timeout, a tag's instead", () => {
  readVitestConfig();
  expect(scenarioTimeouts({}, [])).toEqual({
    globalHook: 3_000,
    hook: 3_000,
    step: 0,
    scenario: 7_000,
  });
  expect(scenarioTimeouts({}, ["@slow"])).toMatchObject({
    step: 0,
    scenario: 20_000,
  });
  expect(globalTimeouts({})).toEqual({ globalHook: 3_000 });
});

test("`.timeouts()`: each in place of Vitest's, `0` none of its own; a tag's timeout in place of `step`", () => {
  readVitestConfig();
  const defaults = { step: 500, hook: 0, globalHook: 60_000 };
  expect(scenarioTimeouts(defaults, ["@plain"])).toEqual({
    globalHook: 60_000,
    hook: 0,
    step: 500,
    scenario: 7_000,
  });
  expect(scenarioTimeouts(defaults, ["@slow"])).toMatchObject({
    step: 0,
    scenario: 20_000,
  });
  expect(scenarioTimeouts({ hook: 200 }, ["@slow"])).toMatchObject({
    hook: 200,
    scenario: 20_000,
  });
  expect(globalTimeouts(defaults)).toEqual({ globalHook: 60_000 });
});

test("`.timeouts()` by a tag's name: its `timeout`; a name that's no tag, or a tag without one, as if left out", () => {
  readVitestConfig();
  const named = { step: "@slow", hook: "@zero", globalHook: "@slower" };
  expect(scenarioTimeouts(named, [])).toEqual({
    globalHook: 30_000,
    hook: 0,
    step: 20_000,
    scenario: 7_000,
  });
  // The scenario's own tag, instead of `step`.
  expect(scenarioTimeouts(named, ["@first"])).toMatchObject({
    step: 0,
    scenario: 10_000,
  });
  for (const none of ["slow", "@plain"]) {
    const defaults = { step: none, hook: none, globalHook: none };
    expect(scenarioTimeouts(defaults, [])).toEqual(scenarioTimeouts({}, []));
    expect(globalTimeouts(defaults)).toEqual(globalTimeouts({}));
  }
});

test("no limit at all: a tag's `0`; Vitest's `0`, `Infinity` and a page's `null` (its JSON)", () => {
  readVitestConfig();
  expect(scenarioTimeouts({ step: 500 }, ["@zero"])).toEqual({
    globalHook: 3_000,
    hook: 3_000,
    step: 0,
  });
  for (const none of [0, Infinity, null as never]) {
    vi.setConfig({ testTimeout: none, hookTimeout: none });
    readVitestConfig();
    expect(scenarioTimeouts({}, [])).toEqual({
      globalHook: 0,
      hook: 0,
      step: 0,
    });
  }
  vi.setConfig({ testTimeout: 7_000, hookTimeout: 3_000 });
});

test("a definition's `timeout`: a number, or a tag's name; a name that's no tag, or a tag without one, as if it weren't written", () => {
  readVitestConfig();
  const { "@lotun/vitest-cucumber": ours, "@cucumber/cucumber": cucumbers } =
    withTagTimeouts(pluginConventions(() => undefined));
  expect(ours.timeoutOf(50, "Before")).toBe(50);
  expect(ours.timeoutOf(0, "Before")).toBe(0);
  expect(ours.timeoutOf("@slow", "Before")).toBe(20_000);
  expect(ours.timeoutOf("@zero", "Before")).toBe(0);
  for (const none of ["slow", "@plain"]) {
    expect(ours.timeoutOf(none, "Before")).toBeUndefined();
  }
  expect(cucumbers.timeoutOf(0, "Before")).toBe(1);
  expect(cucumbers.timeoutOf(-1, "Before")).toBe(0);
});
