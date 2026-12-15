---
"@lotun/cucumber-runtime": patch
---

`conventionOverrides` changes the runtime's two conventions (each reader given `parse`), `conventions` adds a host's own, each complete.
`"@lotun/vitest-cucumber"` reads a call strictly: a step `(pattern, code)`, a hook `(code)` or `({ tags }, code)`, a run hook `(code)`.
New: `runtime.currentDefinition()`; `RunHook` renamed `RunHookInfo`; exported `ConventionOverridesByName`, `ConventionSettings`, `ParseOverrides`.
