# @lotun/storybook-cucumber

## 1.0.0-beta.14

### Patch Changes

- Storybook's addon, a package of its own (it was `@lotun/vitest-cucumber/storybook`): `cucumber(options)` from `@lotun/storybook-cucumber/config` in `.storybook/main.ts`'s `addons` (its `import` globs written from `.storybook/`, as `stories` are), `getCurrentStory()` for the running story (`undefined` outside one), and `<Features />` from `@lotun/storybook-cucumber/blocks` for a docs page's features. Its support code is `@lotun/vitest-cucumber`'s, the same version. Docs: https://lotun-io.github.io/vitest-cucumber/packages/storybook
- Updated dependencies
  - @lotun/vitest-cucumber@1.0.0-beta.14

## 1.0.0-beta.13

### Patch Changes

- The rewrite, published by hand: its notes are 1.0.0-beta.14's.
