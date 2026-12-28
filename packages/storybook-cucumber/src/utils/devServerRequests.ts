// The preview's requests to Storybook's dev server (`storybook dev`), over Vite's HMR connection:
// where its support code's calls were made (`locate`: the page's stacks, each one's location).
// Each a request event and its answer's, the request's id in both. The page's side
// `../worker/preview/devServer.ts`, the server's `../core/preset/pageAnswers.ts`. Anywhere.
import type { DefinitionLocation } from "@lotun/vitest-cucumber/internal/platform";
import { named } from "./names.ts";

/** Each request: what the page sends, what the server answers. */
export interface DevServerRequests {
  locate: {
    request: { stacks: string[] };
    answer: (DefinitionLocation | null)[];
  };
}

/** A request's name. */
export type DevServerRequest = keyof DevServerRequests;

/** What the page sends for request `K`: its id too. */
export type Asked<K extends DevServerRequest> = {
  id: number;
} & DevServerRequests[K]["request"];

/** What the server answers to request `K`: its answer, or its error. */
export type Answered<K extends DevServerRequest> =
  | { id: number; answer: DevServerRequests[K]["answer"] }
  | { id: number; error: string };

/** Request `kind`'s events: the page's, the server's answer's. */
export const eventsOf = (kind: DevServerRequest) => ({
  asked: named(kind),
  answered: named(`${kind}:answer`),
});
