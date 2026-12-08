// Storybook's own frames, left out of what the preview's printer prints as story tests leave them
// out (`./previewPlugin.ts`: the plugin's `frameFilterOf`'s `ignored`): a copy of
// `@storybook/addon-vitest`'s `INTERNAL_FRAME_PATTERNS` (its `src/vitest-plugin/stack-frames.ts`,
// not exported), which its Vitest plugin's `onStackTrace` leaves out of a story test's errors
// before any other filter is asked, as `ignored` does. Checked against the installed addon's
// (`__tests__/storybookFrames.test.ts`). Main only.

/** Storybook's packages' built files, and their pre-bundles. */
export const storybookFrames = [
  /[\\/]storybook[\\/]dist[\\/]/,
  /[\\/]@storybook[\\/][^\\/]+[\\/]dist[\\/]/,
  /[\\/]deps[\\/]@?storybook[@_]/,
];
