// A World's `attach`, `log` and `link` that make no attachment (`RuntimeOptions.attachments`
// false: a host that reads none, the plugin's, where a project annotates its Vitest tests
// itself). Nothing is checked, read or sent; what a step may wait on is kept as cucumber's
// `attach` gives it (`./attachmentManager.ts`): a stream's promise, or its callback called (else a
// step waiting on it hangs to its timeout), the stream left unread. Anywhere.
import type { ICreateAttachment, IWorldOptions } from "../types/world.ts";
import { isStream } from "./attachmentManager.ts";

/** `attach`: a stream's callback called once the call returns, else its promise, resolved. */
const attach = ((
  data: unknown,
  _mediaTypeOrOptions?: unknown,
  callback?: () => void,
): void | Promise<void> => {
  if (!isStream(data)) {
    return;
  }
  if (callback == null) {
    return Promise.resolve();
  }
  // Called later, as cucumber's is (once the stream ends): never inside the step's own call.
  void Promise.resolve().then(callback);
}) as ICreateAttachment;

/** A World's attachment functions that make none. */
export const noAttachments: Pick<IWorldOptions, "attach" | "log" | "link"> = {
  attach,
  log: () => undefined,
  link: () => undefined,
};
