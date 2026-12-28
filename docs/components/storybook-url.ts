// The Storybook example's address (`pnpm docs:storybook`), a link to it opening in a new tab as any
// other site's does (Fumadocs: an `https://` address): the published one, or the one
// `NEXT_PUBLIC_STORYBOOK_URL` gives (`.env.development`: `docs:dev`'s copy).
export const storybookUrl =
  process.env.NEXT_PUBLIC_STORYBOOK_URL ??
  "https://lotun-io.github.io/vitest-cucumber/storybook-static/index.html";
