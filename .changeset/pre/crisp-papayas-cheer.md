---
"@lotun/cucumber-runtime": patch
---

`createPreset(name)` gives a convention and its settings; `createRuntime` takes them as given.
A step's data comes from its convention's `stepData`; `currentDefinition()` also reports transformers and makers.
A hook's tag expression over several lines no longer hangs.
