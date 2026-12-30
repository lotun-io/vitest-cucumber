---
"@lotun/storybook-cucumber": patch
---

In `storybook dev`, scenarios go on working after you save a file the preview imports: the context `AfterAll` closed is made again, and `AfterAll` waits for a running scenario's `After` hooks.
A scenario without steps is a story too, if its Background names one. In story tests, a cancelled scenario no longer shows the error of a loader the cancel stopped.
In `storybook dev`, saving a support file no longer leaves every step undefined, and on Vite 6 an open page gets a support file you add. It follows `stories` and `import` outside its own folder, and starts from Vitest too (`storybookScript`). Stories open again after the debugger was paused at a skipped scenario.
