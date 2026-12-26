// A feature file in Storybook's own preview, as its stories module makes it (the preset's Vite plugin
// writes the call in the module, the feature, its Gherkin, written in:
// `../../core/stories/featureRuntimeModule.ts`' `inPreview`): its stories' helpers
// (`../feature.ts`), each scenario run by the page's runtime (`./runtime.ts`), its After hooks as
// Storybook leaves its story. The module is the
// feature's alone: a feature saved is one hot update, the stories module's. The preview only.
import type { Feature } from "@lotun/vitest-cucumber/internal/platform";
import { createFeature } from "../feature.ts";
import { enterStory, runScenario } from "./runtime.ts";

/** `feature`'s stories' helpers in the preview. */
export const previewFeature = (feature: Feature) =>
  createFeature(
    (line, context, around) => runScenario(feature, line, context, around),
    enterStory,
  );
