// Storybook's preview's host (`@lotun/vitest-cucumber/internal/platform`'s `Host`): the runtime's
// defaults (plain variables, the window's `error`, the timers as the runtime is made: no setup
// file fakes them; no default timeout, the runtime's default too: Storybook has none for a play,
// which runs until it ends or the story changes, someone maybe debugging it; a definition's own
// `timeout` no limit either, but an After hook's, which Storybook waits for as it leaves the story: a
// number, a tag's name, or `0`, as if it had none: there are no Vitest tags here); a call's place by `locate()`'s, asked as the
// support code loads (`./locate.ts`); a warning, `console.warn`'s (the browser's console); no
// parameter types of its own (the Storybook steps' placeholders: the support code's,
// by the addon's extension, `storybook`). The preview only.
import type { Host, Locate } from "@lotun/vitest-cucumber/internal/platform";

/** The preview's host, its calls located by `locate()`'s (asked as the runtime is made). */
export const previewHost = (locate: () => Locate): Host => ({
  environment: {},
  locate: () => locate(),
  warn: (message) => {
    console.warn(message);
  },
  conventions: (conventions) => ({
    ...conventions,
    "@lotun/vitest-cucumber": {
      ...conventions["@lotun/vitest-cucumber"],
      timeoutOf: (timeout, method) =>
        method !== "After"
          ? -1
          : typeof timeout === "number" && timeout > 0
            ? timeout
            : undefined,
    },
  }),
});
