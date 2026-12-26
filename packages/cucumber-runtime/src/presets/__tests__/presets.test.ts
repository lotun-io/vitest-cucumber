import { expect, test } from "vitest";
import type { PresetName } from "../../types/convention.ts";
import { createPreset } from "../presets.ts";

test("each call makes the preset afresh: what a caller changes of one reaches no other", () => {
  const changed = createPreset("@cucumber/cucumber");
  changed.settings.timeouts.step = 1;
  changed.convention.parseArguments.step = () => {
    throw new Error("changed");
  };
  const fresh = createPreset("@cucumber/cucumber");
  expect(fresh.settings.timeouts).toEqual({
    hook: 5000,
    globalHook: 5000,
    step: 5000,
  });
  expect(fresh.convention.parseArguments.step).not.toBe(
    changed.convention.parseArguments.step,
  );
});

test("its convention and its settings: cucumber's and the plugin's", () => {
  const cucumber = createPreset("@cucumber/cucumber");
  const lotun = createPreset("@lotun/vitest-cucumber");
  expect(cucumber.convention.callback).toBe(true);
  expect(lotun.convention.callback).toBe(false);
  expect(cucumber.settings).toMatchObject({
    timeouts: { hook: 5000, globalHook: 5000, step: 5000 },
    skipRemainingHooks: {
      beforeAll: false,
      before: true,
      beforeStep: false,
      afterStep: false,
      after: false,
      afterAll: false,
    },
    coordinator: true,
  });
  expect(lotun.settings).toMatchObject({
    timeouts: {},
    skipRemainingHooks: {
      beforeAll: true,
      before: true,
      beforeStep: true,
      afterStep: true,
      after: true,
      afterAll: true,
    },
    coordinator: false,
  });
  expect(lotun.settings.makeWorld).toBeUndefined();
  expect(lotun.settings.makeContext).toBeUndefined();
});

test("a name that's no preset (an untyped caller's): the runtime's error", () => {
  expect(() => createPreset("other" as PresetName)).toThrow(
    'no preset "other"',
  );
});
