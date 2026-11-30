---
"@lotun/vitest-cucumber": patch
---

Storybook: in `storybook dev`, a save has Storybook re-index only the features whose index entries it changed. A feature added to a stories file no longer re-indexes the other features on it unless their entries change (one of them now has its label, for example). Those needless re-indexes could land while Storybook 10 was building its index, and Storybook's index lost them. Storybook's index generator is no longer wrapped: 1.0.0-beta.11's wait for its builds is gone.
