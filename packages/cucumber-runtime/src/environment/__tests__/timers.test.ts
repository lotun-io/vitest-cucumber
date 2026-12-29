import { afterEach, expect, test, vi } from "vitest";
import { gherkinOf } from "../../__tests__/gherkinOf.ts";
import { pluginSettings, presetConventions } from "../../__tests__/presets.ts";
import { createRuntime } from "../../runner/runner.ts";
import { currentTimers } from "../timers.ts";

afterEach(() => {
  vi.useRealTimers();
});

test("the timers as they are, each usable on its own: a timeout fires, a cleared one doesn't, the clock moves", async () => {
  const { setTimeout, clearTimeout, now, performanceNow } = currentTimers();
  const started = now();
  const startedPrecise = performanceNow();
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 20);
  });
  expect(now() - started).toBeGreaterThanOrEqual(15);
  expect(performanceNow() - startedPrecise).toBeGreaterThanOrEqual(15);
  let fired = false;
  const id = setTimeout(() => {
    fired = true;
  }, 5);
  clearTimeout(id);
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 20);
  });
  expect(fired).toBe(false);
});

test("a host's real timers, saved before a test faked them: a step's timeout still fires, its duration still counts", async () => {
  const timers = currentTimers();
  vi.useFakeTimers();
  const { document, pickles } = gherkinOf(
    `Feature: A
  Scenario: one
    Given a slow step
`,
    "features/a.feature",
  );
  const runtime = createRuntime({
    calls: [
      {
        method: "Given",
        // Cucumber's convention: ours takes no timeout of a step's own.
        convention: "@cucumber/cucumber",
        args: [
          "a slow step",
          { timeout: 20 },
          () =>
            new Promise<void>((resolve) => {
              timers.setTimeout(() => {
                resolve();
              }, 200);
            }),
        ],
      },
    ],
    conventions: presetConventions(),
    settings: pluginSettings(),
    environment: { timers },
  });
  const [pickle] = pickles;
  if (!pickle) {
    throw new Error("no pickle");
  }
  const { query } = await runtime.runScenario({
    gherkinDocument: document,
    pickle,
  });
  const result = query.results()[0]?.result;
  expect(result?.status).toBe("FAILED");
  expect(result?.message).toContain("timed out in 20ms");
  expect(result?.duration.nanos ?? 0).toBeGreaterThan(0);
});
