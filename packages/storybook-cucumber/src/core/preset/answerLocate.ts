// The dev server's answer to where the preview's support code calls were made
// (`../../utils/locateRequest.ts`; the page's side `../../worker/preview/askLocate.ts`), over Vite's
// HMR connection (`storybook dev`). Main only.
import type { ViteDevServer } from "vite";
import {
  type CallLocations,
  type LocateRequest,
  type LocateResponse,
  locateAnswered,
  locateAsked,
} from "../../utils/locateRequest.ts";

/**
 * Answers the page's requests on dev server `server` with `locate`: always (its error sent back: a
 * handler's throw would only be logged here, the page waiting).
 */
export const answerLocate = (
  server: Pick<ViteDevServer, "ws">,
  locate: (stacks: readonly string[]) => Promise<CallLocations>,
) => {
  server.ws.on(locateAsked, ({ id, stacks }: LocateRequest, client) => {
    void locate(stacks)
      .then(
        (answer): LocateResponse => ({ id, answer }),
        (error: unknown): LocateResponse => ({ id, error: String(error) }),
      )
      .then((response) => {
        client.send(locateAnswered, response);
      });
  });
};
