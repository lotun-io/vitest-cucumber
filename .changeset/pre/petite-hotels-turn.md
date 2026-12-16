---
"@lotun/storybook-cucumber": patch
---

In story tests, the story's `abortSignal` aborts when Vitest cancels the scenario's test, and a timeout is reported at the step or hook that was running.
A scenario names a story of its stories file (no `"default"`); with CSF factories, `definePreview({ addons: [cucumber()] })` from the new `/preview` entry runs BeforeAll before the first story renders.
In `storybook dev`, a saved feature plays its open story once, with its new steps, and a `.feature` outside `stories` is no longer linked to its stories file.
Stories files are read by Storybook's own indexers: Svelte CSF (`.stories.svelte`) works.
