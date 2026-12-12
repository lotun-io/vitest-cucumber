---
"@lotun/vitest-cucumber": patch
---

A project whose `package.json` has no `"type": "module"` can load the plugin from a `vitest.config.ts`: the package's exports have a `default` condition. The package is still ESM only (Vite warns about a config it loads as CommonJS).
