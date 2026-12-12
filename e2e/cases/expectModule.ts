// Vitest's `expect` as a module of the project's own (`features/support/expect.ts`), each mode's:
// Vitest's where Vitest runs, Storybook's own (`storybook/test`, its matchers Vitest's) in
// Storybook's UI, which has no Vitest. A case's steps import it from there, so their file is the
// same in every mode. Imported, then exported: Storybook's Vite builder rewrites an import of
// `storybook/test` to its global as text (`const { expect } = __STORYBOOK_MODULE_TEST__;`), an
// `export { expect } from "storybook/test"` to a syntax error (`export { expect } = …`).
import { byMode } from "../utils/cases.ts";

const fromVitest = `
import { expect } from "vitest";

export { expect };
`;

const fromStorybook = `
import { expect } from "storybook/test";

export { expect };
`;

export const expectModule = byMode({
  node: fromVitest,
  browser: fromVitest,
  // Story tests run in Vitest's page.
  storybook: fromVitest,
  "storybook-ui-build": fromStorybook,
  "storybook-ui-dev": fromStorybook,
});
