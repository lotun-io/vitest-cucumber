// The preview's request to Storybook's dev server for where its support code's calls were made, over
// Vite's HMR connection: the page's stacks (`../worker/preview/locate.ts`), the server's locations
// (`../core/preset/previewPlugin.ts`). Anywhere.
import type { DefinitionLocation } from "@lotun/vitest-cucumber/internal/platform";

/** The page's request's event. */
export const locateEvent = "storybook-cucumber:locate";

/** The server's answer's event. */
export const locatedEvent = "storybook-cucumber:located";

/** The page's request: its stacks, and its id (the answer's). */
export interface LocateRequest {
  id: number;
  stacks: string[];
}

/** The server's answer: each stack's location (`null`: none), or its error. */
export type LocateResponse =
  | { id: number; locations: (DefinitionLocation | null)[] }
  | { id: number; error: string };
