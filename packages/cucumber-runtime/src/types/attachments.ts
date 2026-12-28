// A test case's attachments, as cucumber's runtime emits them: what a step or hook attaches (its
// test case's `record`, `../runner/scenario/testStepResults.ts`), completed into an `attachment` message on the
// running test step. A World's maker gets `attach` (`WorldRun`): cucumber's World made by the
// runtime gives it its `attach`, `log` and `link` through cucumber's attachment manager
// (`../cucumber/`); another World's maker does what it likes with it. Anywhere.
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
