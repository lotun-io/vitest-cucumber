---
"@lotun/vitest-cucumber": patch
"@lotun/cucumber-runtime": patch
---

A project can have its own `cucumber()` next to one it inherits with `extends: true`: its own is used.
The runtime: a step cancelled before it starts gets the host's error and says which step it was, and one error that ends two parameter types is reported once.
The runtime's exported types no longer depend on `@cucumber/core`, so a host that writes type declarations compiles.
