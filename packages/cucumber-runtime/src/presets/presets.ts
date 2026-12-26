// The runtime's presets by name (`createPreset`): a convention's rules and the settings a run in
// its style starts with, cucumber's (`./cucumber.ts`) or the plugin's (`./vitestCucumber.ts`), for
// a caller to give `createRuntime` as they are or changed (a spread: the runtime merges nothing).
// Each call makes them afresh, so whatever a caller changes reaches no other caller or runtime. A
// name that's no preset is the runtime's error. Anywhere.
import type { Preset, PresetName } from "../types/convention.ts";
import { RuntimeError } from "../utils/errors.ts";
import { cucumberPreset } from "./cucumber.ts";
import { vitestCucumberPreset } from "./vitestCucumber.ts";

const presets: Record<PresetName, () => Preset> = {
  "@cucumber/cucumber": cucumberPreset,
  "@lotun/vitest-cucumber": vitestCucumberPreset,
};

/** The preset `name`: its convention and its settings, made for the caller alone. */
export const createPreset = (name: PresetName): Preset => {
  if (!Object.hasOwn(presets, name)) {
    throw new RuntimeError(`no preset "${String(name)}"`, { kind: "internal" });
  }
  return presets[name]();
};
