---
"@lotun/storybook-cucumber": patch
---

`storybook build`: the docs block (`<Features />`) has every stories file's features. The features were collected as Vite loaded them, before Storybook's index had linked them all, so a build could publish docs pages with some or none of their features.
