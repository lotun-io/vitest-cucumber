---
"@lotun/storybook-cucumber": patch
---

`storybook dev`: Storybook's components module is pre-bundled only in a project with `@storybook/addon-docs` (the docs block needs both). A project without it no longer builds a chunk no page loads.
