---
"@lotun/vitest-cucumber": patch
---

`defineSupport()` is a chain in place of its options object: `.context()`, `.world()`, then `.extend({ parameterTypes, steps })` as often as needed, each call inferred in turn.
A step package is a plain `{ parameterTypes, steps }` object, checked by `.extend()` against the project's World, context and parameter types; `.context()`'s `parameters` is `unknown`.
No longer exported: `ContextOptions`, `SupportOptions`, `SupportTypes`, `ParameterTypeDefinition`, `StepPattern` (https://lotun-io.github.io/vitest-cucumber/guides/support-code/world-and-context).
