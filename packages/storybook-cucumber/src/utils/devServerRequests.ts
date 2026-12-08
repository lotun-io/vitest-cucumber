// The preview's requests to Storybook's dev server (`storybook dev`), over Vite's HMR connection:
// where its support code's calls were made (`locate`: the page's stacks, each one's location), and
// an error's text (`print`: the page's copy of an error and its cause chain, as Vitest prints them).
// Each a request event and its answer's, the request's id in both. The page's side
// `../worker/preview/devServer.ts`, the server's `../core/preset/previewPlugin.ts`. Anywhere.
import type { DefinitionLocation } from "@lotun/vitest-cucumber/internal/platform";

/** Each request: what the page sends, what the server answers. */
export interface DevServerRequests {
  locate: {
    request: { stacks: string[] };
    answer: (DefinitionLocation | null)[];
  };
  print: { request: { error: object; codeFrame: boolean }; answer: string };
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
  asked: `storybook-cucumber:${kind}`,
  answered: `storybook-cucumber:${kind}:answer`,
});
