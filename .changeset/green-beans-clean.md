---
"@lotun/storybook-cucumber": patch
---

In story tests, the story's `abortSignal` aborts when Vitest cancels the scenario's test.
A timeout is reported at the step or hook that was running.
