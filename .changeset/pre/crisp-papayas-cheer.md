---
"@lotun/cucumber-runtime": patch
---

`createPreset(name)` gives a convention and its settings; `createRuntime` takes them as given.
Extensions have their own World and context; each function has its own limit and `signal`, the host's own code too (`runHostCode()`).
One `around` per run, one `RuntimeError` told apart by `kind`; `beforeDefinition` and `beforeError` replace `currentDefinition()`. A timeout of `0` is no limit, an option of `undefined` its default. After hooks always get `result`.
