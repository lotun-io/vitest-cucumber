// The dev server's answers to the preview's requests (`../../utils/devServerRequests.ts`; the page's
// side `../../worker/preview/devServer.ts`), over Vite's HMR connection (`storybook dev`). Main only.
import type { ViteDevServer } from "vite";
import {
  type Answered,
  type Asked,
  type DevServerRequest,
  type DevServerRequests,
  eventsOf,
} from "../../utils/devServerRequests.ts";

/**
 * Answers the page's requests `kind` on dev server `server` with `answer`: always (its error sent
 * back: a handler's throw would only be logged here, the page waiting).
 */
export const answerPage = <K extends DevServerRequest>(
  server: Pick<ViteDevServer, "ws">,
  kind: K,
  answer: (
    request: Asked<K>,
  ) => Promise<DevServerRequests[K]["answer"]> | DevServerRequests[K]["answer"],
) => {
  const { asked, answered } = eventsOf(kind);
  server.ws.on(asked, (request: Asked<K>, client) => {
    void Promise.resolve(request)
      .then(answer)
      .then(
        (value): Answered<K> => ({ id: request.id, answer: value }),
        (error: unknown): Answered<K> => ({
          id: request.id,
          error: String(error),
        }),
      )
      .then((response) => {
        client.send(answered, response);
      });
  });
};
