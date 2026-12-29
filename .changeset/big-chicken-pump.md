---
"@lotun/storybook-cucumber": patch
---

In `storybook dev`, scenarios go on working after you save a file the preview imports: the context `AfterAll` closed is made again.
In story tests, a cancelled scenario no longer shows the error of a loader the cancel stopped.
