// The preview's one request to Storybook's dev server (`storybook dev`), over Vite's HMR connection:
// where its support code's calls were made (the page's stacks, each one's location). An event and
// its answer's, the request's id in both. The page's side `../worker/preview/askLocate.ts`, the
// server's `../core/preset/answerLocate.ts`. Anywhere.
import type { DefinitionLocation } from "@lotun/vitest-cucumber/internal/platform";
import { named } from "./names.ts";

/** The page's event, with a `LocateRequest`. */
export const locateAsked = named("locate");

/** The server's event, with a `LocateResponse`. */
export const locateAnswered = named("locate:answer");

/** What the page sends. */
export interface LocateRequest {
  id: number;
  stacks: string[];
}

/** Each stack's location (`null`: nowhere). */
export type CallLocations = (DefinitionLocation | null)[];

/** What the server answers: the locations, or its error. */
export type LocateResponse =
  { id: number; answer: CallLocations } | { id: number; error: string };
