---
"@lotun/storybook-cucumber": patch
---

`storybookExtension` is now `storybook`, added by `.extend({ storybook })`; `getCurrentStory()` is removed.
A feature's stories file must be one Storybook lists; its stories go under that file's full title. Some story ids change (names with digits or single letters).
Storybook's UI has the timeouts of your Vitest project (https://lotun-io.github.io/vitest-cucumber/packages/storybook/configuration#timeouts-in-storybooks-ui). In story tests, a story's loaders, `beforeEach`, render and `afterEach` have a limit each. `<Features>` takes a function as its children.
