---
"@lotun/vitest-cucumber": patch
---

Firefox and WebKit: an error a support code call throws that isn't the plugin's own (a `TypeError` from a wrong argument) keeps the frame of the call. The call's first frame was dropped, so the error pointed at the caller's caller.
