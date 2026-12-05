---
"@lotun/vitest-cucumber": patch
---

Browser mode: in a project with `test.browser.enabled` (in its config or on the command line, `vitest --browser`), the feature files' tests run in the page, with the same support code API as node mode: steps and hooks at their Gherkin lines, their places mapped to the support files, cucumber's summaries. The packages the page needs are pre-bundled as Vite starts, so no reload mid-run. `compatibility` is ignored there: cucumber's own code needs Node.js.
