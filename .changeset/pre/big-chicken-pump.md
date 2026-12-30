---
"@lotun/storybook-cucumber": patch
---

In `storybook dev`, scenarios go on working after you save a file the preview imports: the context `AfterAll` closed is made again.
In story tests, a cancelled scenario no longer shows the error of a loader the cancel stopped.
In `storybook dev`, saving a support file no longer leaves every step undefined, and on Vite 6 an open page gets a support file you add.
