---
"@lotun/storybook-cucumber": patch
---

Storybook's addon, a package of its own (it was `@lotun/vitest-cucumber/storybook`): `cucumber(options)` from `@lotun/storybook-cucumber/config` in `.storybook/main.ts`'s `addons` (its `import` globs written from `.storybook/`, as `stories` are), `getCurrentStory()` for the running story (`undefined` outside one), and `<Features />` from `@lotun/storybook-cucumber/blocks` for a docs page's features. Its support code is `@lotun/vitest-cucumber`'s, the same version. Docs: https://lotun-io.github.io/vitest-cucumber/packages/storybook
