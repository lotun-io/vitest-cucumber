// Storybook's preview's host (`@lotun/vitest-cucumber/internal/platform`'s `Host`): the runtime's
// defaults (plain variables, the window's `error`, the timers as the runtime is made: no setup
// file fakes them) and what the page can be held by, `isPaused` (`./panelPauses.ts`: a limit starts again
// after a pause); a definition's `timeout` a Vitest tag's name too (`limits`: the project's Vitest
// settings, `./runtime.ts`); a call's place by `locate()`'s, asked as the
// support code loads (`./locate.ts`); a warning, `console.warn`'s (the browser's console); no
// parameter types of its own (the Storybook steps' placeholders: the support code's,
// by the addon's extension, `storybook`). The preview only.
import type {
  createLimits,
  Host,
  Locate,
} from "@lotun/vitest-cucumber/internal/platform";

/** The preview's host, its calls located by `locate()`'s (asked as the runtime is made). */
export const previewHost = (
  { locate, isPaused }: { locate: () => Locate; isPaused: () => boolean },
  { withTagTimeouts }: Pick<ReturnType<typeof createLimits>, "withTagTimeouts">,
): Host => ({
  environment: { isPaused },
  locate: () => locate(),
  warn: (message) => {
    console.warn(message);
  },
  conventions: withTagTimeouts,
});
