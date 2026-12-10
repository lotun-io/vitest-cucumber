// Storybook's preview's host (`@lotun/vitest-cucumber/internal/platform`'s `Host`): the runtime's
// defaults (plain variables, the window's `error`, the timers as the runtime is made: no setup
// file fakes them), but no default timeouts (Storybook has none for a play: it runs until it ends,
// or the story changes; a definition's own `timeout` still applies); each step's code a step of
// the running story (`../story.ts`'s `aroundStep`, the Interactions panel); the support code
// imported as it is; a call's place by `locate` (`./locate.ts`); the Storybook steps' placeholders
// aliases of `{string}`, as story tests define them. The preview only.
import type { Host, Locate } from "@lotun/vitest-cucumber/internal/platform";
import { storybookParameterTypes } from "../../utils/storybookPlaceholders.ts";
import { aroundStep } from "../story.ts";

/** The preview's host, its calls located by `locate`. */
export const previewHost = (locate: Locate): Host => ({
  environment: {
    defaultTimeouts: { test: -1, hook: -1 },
    aroundTestStep: aroundStep,
    parameterTypes: storybookParameterTypes,
  },
  loadSupport: async (_run, importSupport) => {
    await importSupport();
    return undefined;
  },
  locate: () => locate,
});
