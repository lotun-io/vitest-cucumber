// The preview's requests to Storybook's dev server (`../../utils/devServerRequests.ts`), over Vite's
// HMR connection (`storybook dev`; a static build has none). Without an answer (the server's error,
// warned; the connection lost; none in 5 s, Storybook's own request timeout; a request that can't
// be sent, Vite's client sending JSON) the page goes on without it. Vite's client holds a request
// until its connection opens. The preview only.
/// <reference types="vite/client" />
import {
  type Answered,
  type DevServerRequest,
  type DevServerRequests,
  eventsOf,
} from "../../utils/devServerRequests.ts";
import { packageName } from "../../utils/packageName.ts";

/** How long the page waits for the dev server's answer. */
const answerTimeout = 5000;

let lastRequest = 0;

/** Whether the page has a dev server (`storybook dev`). */
export const hasDevServer = () => import.meta.hot !== undefined;

/**
 * The dev server's answer to request `kind`, or none (`what`: what it does, for the warning of its
 * error).
 */
export const askDevServer = <K extends DevServerRequest>(
  kind: K,
  request: DevServerRequests[K]["request"],
  what: string,
): Promise<DevServerRequests[K]["answer"] | undefined> => {
  const hot = import.meta.hot;
  if (!hot) {
    return Promise.resolve(undefined);
  }
  const { asked, answered } = eventsOf(kind);
  lastRequest += 1;
  const id = lastRequest;
  return new Promise((resolve) => {
    const done = (answer?: DevServerRequests[K]["answer"]) => {
      clearTimeout(timer);
      hot.off(answered, onAnswer);
      hot.off("vite:ws:disconnect", lost);
      resolve(answer);
    };
    const onAnswer = (response: Answered<K>) => {
      if (response.id !== id) {
        return;
      }
      if ("error" in response) {
        console.warn(
          `[${packageName}] the dev server couldn't ${what} (${response.error})`,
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
    hot.on(answered, onAnswer);
    hot.on("vite:ws:disconnect", lost);
    try {
      hot.send(asked, { id, ...request });
    } catch {
      done();
    }
  });
};
