// A cucumber World's `attach`, `log` and `link` (node mode's cucumber API, `./host.ts`) that make no
// attachment: the plugin reads no messages, a project annotates its Vitest tests itself. Nothing is
// checked, read or sent; what a step may wait on is kept as cucumber's `attach` gives it
// (13.3.0's `lib/runtime/attachment_manager/index.ts`): a stream's (`isReadable`, as cucumber tells
// one) promise, or its callback called (else a step waiting on it hangs to its timeout), the stream
// left unread. Node mode only.
import type { IWorldOptions } from "@cucumber/cucumber";
import { isReadable } from "node:stream";

/** `attach`: a stream's callback called once the call returns, else its promise, resolved. */
const attach = ((
  data: unknown,
  _mediaTypeOrOptions?: unknown,
  callback?: () => void,
): void | Promise<void> => {
  if (!isReadable(data as NodeJS.ReadableStream)) {
    return;
  }
  if (callback == null) {
    return Promise.resolve();
  }
  // Called later, as cucumber's is (once the stream ends): never inside the step's own call.
  void Promise.resolve().then(callback);
}) as IWorldOptions["attach"];

/** A World's attachment functions that make none. */
export const noAttachments: Pick<IWorldOptions, "attach" | "log" | "link"> = {
  attach,
  log: () => undefined,
  link: () => undefined,
};
