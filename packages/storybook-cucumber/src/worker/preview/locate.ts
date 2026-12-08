// Where the preview's support code calls were made. In `storybook dev`, the stacks sent to the dev
// server over Vite's HMR connection, which maps them with its source maps as browser mode's main
// does (`../../core/preset/previewPlugin.ts`, the plugin's `devServerLocate`). In a static build (no
// server, no source maps), or without an answer (the dev server's error, warned; the connection
// lost; none in 5 s, Storybook's own request timeout), each stack's first frame as the browser has
// it, from the page's folder (a built asset's `assets/…`), as Storybook's own panel shows a story's
// frames. The preview only.
/// <reference types="vite/client" />
import {
  type DefinitionLocation,
  type Locate,
  stackLocate,
} from "@lotun/vitest-cucumber/internal/platform";
import { packageName } from "../../utils/packageName.ts";
import {
  locatedEvent,
  locateEvent,
  type LocateRequest,
  type LocateResponse,
} from "../../utils/previewLocate.ts";

/** How long the page waits for the dev server's answer. */
const answerTimeout = 5000;

/** The page's folder's path (its `location`: the addon's types have no DOM). */
const pageFolder = () =>
  new URL(
    "./",
    (globalThis as { location?: { href: string } }).location?.href ??
      "http://localhost/",
  ).pathname;

let lastRequest = 0;

/**
 * The dev server's locations of `stacks`, or none: no dev server (a static build: no `hot`), its
 * error (warned), the HMR connection lost, or no answer in time. Vite's client holds the request
 * until its connection opens.
 */
const askDevServer = (
  stacks: readonly string[],
): Promise<(DefinitionLocation | undefined)[] | undefined> => {
  const hot = import.meta.hot;
  if (!hot) {
    return Promise.resolve(undefined);
  }
  lastRequest += 1;
  const id = lastRequest;
  return new Promise((resolve) => {
    const done = (locations?: (DefinitionLocation | undefined)[]) => {
      clearTimeout(timer);
      hot.off(locatedEvent, answered);
      hot.off("vite:ws:disconnect", lost);
      resolve(locations);
    };
    const answered = (response: LocateResponse) => {
      if (response.id !== id) {
        return;
      }
      if ("error" in response) {
        console.warn(
          `[${packageName}] the dev server couldn't locate the support code's calls (${response.error})`,
        );
        done();
        return;
      }
      done(response.locations.map((location) => location ?? undefined));
    };
    const lost = () => {
      done();
    };
    const timer = setTimeout(lost, answerTimeout);
    hot.on(locatedEvent, answered);
    hot.on("vite:ws:disconnect", lost);
    hot.send(locateEvent, { id, stacks: [...stacks] } satisfies LocateRequest);
  });
};

/** The preview's `locate`: the dev server's, else each stack's first frame from the page's folder. */
export const previewLocate = (): Locate => {
  const raw = stackLocate(pageFolder());
  return async (stacks) => (await askDevServer(stacks)) ?? raw(stacks);
};
