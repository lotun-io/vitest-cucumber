---
"@lotun/storybook-cucumber": patch
---

Story tests: the loaders, `beforeEach`, the render and `afterEach` of a story have a limit each, `hookTimeout`.
The Interactions panel holds a step before it starts, never inside a hook, and a pause takes none of its time.
Every failure of a scenario is in one console group. A failed `storybook build` leaves no process behind.
