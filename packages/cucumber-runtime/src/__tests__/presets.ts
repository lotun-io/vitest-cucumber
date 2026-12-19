// The runtime's unit tests' conventions and settings, as a host gives them `createRuntime`: both
// presets' conventions, the plugin's preset's settings (the plugin's own run), each made afresh
// and a test's to change, as a host changes them (a spread).
import { createPreset } from "../presets/presets.ts";
import type {
  ConventionRules,
  PresetName,
  Settings,
} from "../types/convention.ts";

/** Both presets' conventions, by name. */
export const presetConventions = (): Record<PresetName, ConventionRules> => ({
  "@cucumber/cucumber": createPreset("@cucumber/cucumber").convention,
  "@lotun/vitest-cucumber": createPreset("@lotun/vitest-cucumber").convention,
});

/** Both presets' conventions, `name`'s made by `change` of the preset's own. */
export const conventionsWith = (
  name: PresetName,
  change: (own: ConventionRules) => ConventionRules,
): Record<PresetName, ConventionRules> => {
  const conventions = presetConventions();
  return { ...conventions, [name]: change(conventions[name]) };
};

/** The plugin's preset's settings: no World, no context, no default timeout, no coordinator. */
export const pluginSettings = (): Settings =>
  createPreset("@lotun/vitest-cucumber").settings;
