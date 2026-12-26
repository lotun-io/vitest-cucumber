---
"@lotun/cucumber-runtime": patch
---

`createPreset(name)` gives a convention and its settings; `createRuntime` takes them as given.
Extensions have their own World and context; each function has its own limit and `signal`.
One `around` per run, one `RuntimeError` told apart by `kind`; `currentDefinition()` is removed. After hooks always get `result`.
