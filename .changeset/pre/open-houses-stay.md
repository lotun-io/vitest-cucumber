---
"@lotun/cucumber-runtime": patch
---

A step cancelled before it starts gets the host's error and says which step it was, and one error that ends two parameter types is reported once.
The exported types no longer depend on `@cucumber/core`, so a host that writes type declarations compiles.
