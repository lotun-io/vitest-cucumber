// A feature file's module in Storybook's own preview, as its stories module imports it (the preset's
// Vite plugin writes it: `../../core/preset/previewPlugin.ts`, the feature, its Gherkin, written in):
// its stories' helpers (`../feature.ts`), each scenario run by the page's runtime
// (`./runtime.ts`). The preview only.
import type { Feature } from "@lotun/vitest-cucumber/internal/platform";
import { createFeature } from "../feature.ts";
import { runScenario } from "./runtime.ts";

/** `feature`'s stories' helpers in the preview. */
export const previewFeature = (feature: Feature) =>
  createFeature((line, context, aroundStep) =>
    runScenario(feature, line, context, aroundStep),
  );
