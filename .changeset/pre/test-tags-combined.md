---
"@lotun/vitest-cucumber": patch
---

A test's tags are its scenario's in order, as Storybook combines a story's, in every mode: a later `@tag(!smoke)` takes `smoke` off, a later `@tag(smoke)` puts it back, and `!smoke` is never a tag of its own. In a Storybook project a story test also has its stories file's tags (the meta's, the story's own) and the preview's, without Storybook's built-in ones. Before, a tag taken off anywhere was off the test even when put back, and node and browser mode kept `!smoke` as a tag.
