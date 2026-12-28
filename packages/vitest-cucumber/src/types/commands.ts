// The browser commands a page sends main (Vitest's `commands`, `vitest/browser`), their arguments
// and answers: `vitestCucumberLocate`, where the support code's calls were made (each stack's first
// frame, mapped by main: `../core/browser/locate.ts`, `../worker/browser/locate.ts`). Anywhere.
import type { DefinitionLocation } from "@lotun/cucumber-runtime";

/** Where each stack's first frame is, from the project's root; `null` if nowhere (JSON). */
export type LocateCommand = (
  stacks: readonly string[],
) => Promise<(DefinitionLocation | null)[]>;

declare module "vitest/browser" {
  interface BrowserCommands {
    vitestCucumberLocate: LocateCommand;
  }
}
