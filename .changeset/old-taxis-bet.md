---
"@lotun/vitest-cucumber": patch
"@lotun/storybook-cucumber": patch
---

A shared folder with a copy of the plugin or the addon of its own (a monorepo's package) works in browser mode and in Storybook too: a page uses the project's copy.
Story tests with `vitest --watch`: saving a component or a stories file runs the scenarios on its stories again.
Scenarios of very large feature files (a thousand and more) run faster.
