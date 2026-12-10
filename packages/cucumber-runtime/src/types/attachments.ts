// A test case's attachments, as cucumber's runtime emits them: what a step or hook attaches (the
// runtime's `attach`, `../runner/runner.ts`), completed into an `attachment` message on the
// running test step. The runtime makes no World of its own, so no `attach`, `log` or `link`: whoever
// makes the World gives it those (the compatibility kit: cucumber's attachment manager on
// `attach`). Anywhere.
import type { Attachment } from "@cucumber/messages";

/** An attachment as its World's functions make it: the runtime completes its message. */
export type AttachmentBody = Pick<
  Attachment,
  "body" | "contentEncoding" | "mediaType" | "fileName"
>;

/**
 * Adds an attachment to the running test case's messages, made by its step or hook running (its
 * ids and time the runtime's); throws cucumber's error when none is running.
 */
export type RecordAttachment = (attachment: AttachmentBody) => void;
