---
"@lotun/vitest-cucumber": patch
---

Storybook: in `storybook dev`, a feature's stories no longer vanish from the sidebar (an open one showing "Couldn't find story matching id … after HMR", until another file was saved) when a feature file or stories file is saved. The plugin re-indexes the features a save leaves out of date, and Storybook 10's index lost those invalidated while it was building an index; the plugin now waits for that build first. Fixed in Storybook 11 itself.
