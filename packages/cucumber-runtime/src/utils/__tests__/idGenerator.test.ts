import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { gherkinOf } from "../../__tests__/gherkinOf.ts";
import { createPreset, createRuntime } from "../../index.ts";
import { IdGenerator } from "../idGenerator.ts";

// A page that isn't secure (plain http, not `localhost`): `crypto` without `randomUUID`.
beforeEach(() => {
  const { crypto } = globalThis;
  vi.stubGlobal("crypto", {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a random UUID, version 4, another each time, on a page that isn't secure", () => {
  const newId = IdGenerator.uuid();
  const ids = Array.from({ length: 1000 }, newId);

  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) {
    expect(id).toMatch(
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
    );
  }
});

test("a runtime given no `newId` runs its hooks and scenarios on a page that isn't secure", async () => {
  const convention = "@lotun/vitest-cucumber";
  const preset = createPreset(convention);
  const { document, pickles } = gherkinOf(
    "Feature: a\n  Scenario: one\n    Given a step\n",
    "features/a.feature",
  );
  const ran: string[] = [];
  const runtime = createRuntime({
    calls: [
      { method: "BeforeAll", args: [() => ran.push("BeforeAll")], convention },
      { method: "Before", args: [() => ran.push("Before")], convention },
      {
        method: "Given",
        args: ["a step", () => void ran.push("step")],
        convention,
      },
    ],
    conventions: { [convention]: preset.convention },
    settings: preset.settings,
  });

  await runtime.beforeAll();
  for (const pickle of pickles) {
    const run = await runtime.runScenario({
      gherkinDocument: document,
      pickle,
    });
    expect(run.success).toBe(true);
  }
  expect(ran).toEqual(["BeforeAll", "Before", "step"]);
});
