// A preset of the sandbox's own (listed in `./main.ts`' addons): Vite pre-bundles
// `react/jsx-dev-runtime` (Storybook's `optimizeViteDeps`). The repository serves the addon's
// `<Features />` block from its source (`packages/storybook-cucumber/src/worker/blocks/`), its TSX
// compiled by Vite's dev JSX, and Storybook lists only `react/jsx-runtime`: without this, a docs page
// with the block found the dev runtime as it first loaded on a cold cache and reloaded once. The
// built block imports `react/jsx-runtime`: a user's project needs none of this (the e2e `docsPages`
// config has the same preset). Storybook's main process only.
export const optimizeViteDeps = ["react/jsx-dev-runtime"];
