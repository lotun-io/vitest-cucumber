// The preview's support module: a placeholder. Where the preset runs (Storybook's dev server and its
// builds), its Vite plugin serves its own code for this module's import instead
// (`../../core/preset/supportModule.ts`): the support files' import, and the run they're loaded for
// (the project's root, the run's options), written in as Storybook builds (a static build has no
// server to ask). This file's code runs only without the preset: no support, which the runtime says
// (`./runtime.ts`, which imports it dynamically: a build never inlines its `undefined`). Browser-safe.
import type { FeatureRun } from "@lotun/vitest-cucumber/internal/platform";

/** The project's support code, and the run it's loaded for. */
export interface PreviewSupport {
  importSupport: () => Promise<void>;
  run: FeatureRun;
}

/** The project's support code: none here (the preset serves this module's code). */
export const support: PreviewSupport | undefined = undefined;
