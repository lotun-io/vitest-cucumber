---
"@lotun/cucumber-runtime": patch
---

New: `runHostCode()` runs what the host itself does around a scenario, with a limit and a `signal`, as a hook is run.
`isPaused` is removed: the time an `around` waits before it runs the code counts to no limit.
