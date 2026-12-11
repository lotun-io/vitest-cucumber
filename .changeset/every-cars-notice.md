---
"@lotun/storybook-cucumber": patch
---

The addon's `import` globs are written from `.storybook/`, the way Storybook reads `stories`: `cucumber({ import: ["../features/**/*.ts"] })` in `.storybook/main.ts` (was `features/**/*.ts`). Absolute globs are kept as they are.
