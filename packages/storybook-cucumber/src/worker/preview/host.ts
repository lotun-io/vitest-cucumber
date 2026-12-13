// Storybook's preview's host (`@lotun/vitest-cucumber/internal/platform`'s `Host`): the runtime's
// defaults (plain variables, the window's `error`, the timers as the runtime is made: no setup
// file fakes them; no default timeout, the runtime's default too: Storybook has none for a play,
// which runs until it ends or the story changes, a definition's own `timeout` still applying); a
// call's place by `locate` (`./locate.ts`); the Storybook steps' placeholders aliases of
// `{string}`, as story tests define them. The preview only.
import type { Host, Locate } from "@lotun/vitest-cucumber/internal/platform";
import { storybookParameterTypes } from "../../utils/storybookPlaceholders.ts";

/** The preview's host, its calls located by `locate`. */
export const previewHost = (locate: Locate): Host => ({
  environment: {
    parameterTypes: storybookParameterTypes,
  },
  locate: () => locate,
});
