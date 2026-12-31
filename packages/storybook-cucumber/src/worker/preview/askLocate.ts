// The preview's question to Storybook's dev server, where its support code's calls were made
// (`../../utils/locateRequest.ts`), over Vite's HMR connection (`storybook dev`; a static build has
// none). Without an answer (the server's error, warned; the connection lost; none in 5 s,
// Storybook's own request timeout; a request that can't be sent, Vite's client sending JSON) the
// page goes on without it. Vite's client holds a request until its connection opens. The preview
// only.
/// <reference types="vite/client" />
import {
  type CallLocations,
  type LocateRequest,
  type LocateResponse,
  locateAnswered,
  locateAsked,
} from "../../utils/locateRequest.ts";
import { packageName } from "../../utils/names.ts";

/** How long the page waits for the dev server's answer. */
const answerTimeout = 5000;

/** Vite's HMR connection, as the request uses it. */
export type HotConnection = Pick<
  NonNullable<ImportMeta["hot"]>,
  "on" | "off" | "send"
>;

/** Asks the dev server on connection `hot` (none: a static build, no answer). */
export const locateAsker = (hot: HotConnection | undefined) => {
  let lastRequest = 0;
  /** Where each of `stacks` was made, or no answer. */
  return (stacks: readonly string[]): Promise<CallLocations | undefined> => {
    if (!hot) {
      return Promise.resolve(undefined);
    }
    lastRequest += 1;
    const request: LocateRequest = { id: lastRequest, stacks: [...stacks] };
    return new Promise((resolve) => {
      const done = (answer?: CallLocations) => {
        clearTimeout(timer);
        hot.off(locateAnswered, onAnswer);
        hot.off("vite:ws:disconnect", lost);
        resolve(answer);
      };
      const onAnswer = (response: LocateResponse) => {
        if (response.id !== request.id) {
          return;
        }
        if ("error" in response) {
          console.warn(
            `[${packageName}] the dev server couldn't locate the support code's calls (${response.error})`,
          );
          done();
          return;
        }
        done(response.answer);
      };
      const lost = () => {
        done();
      };
      const timer = setTimeout(lost, answerTimeout);
      hot.on(locateAnswered, onAnswer);
      hot.on("vite:ws:disconnect", lost);
      try {
        hot.send(locateAsked, request);
      } catch {
        done();
      }
    });
  };
};

/** Asks the dev server on the page's own connection. */
export const askLocate = locateAsker(import.meta.hot);
