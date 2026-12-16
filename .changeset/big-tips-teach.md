---
"@lotun/vitest-cucumber": patch
---

Cucumber's message types that the hooks' parameters hold are re-exported, types only, by `@lotun/vitest-cucumber/@cucumber/messages`: a project emitting declarations needs no `@cucumber/messages` of its own.
`Status` is cucumber's enum re-exported, not a copy of it.
