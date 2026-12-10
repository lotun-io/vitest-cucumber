// Cucumber's API, for support code written for cucumber-js (`"@cucumber"` calls: a project
// migrating to `@lotun`'s), as a host that has loaded cucumber gives it (`RuntimeEnvironment`'s
// `"@cucumber"`): cucumber's own `World` and `DataTable` (its code's `instanceof` holds), and what
// a World's `attach`, `log` and `link` do. The runtime has none of cucumber's classes of its own.
// Anywhere.
import type { Attachment, PickleTable } from "@cucumber/messages";

/**
 * A World's attachment function: its types the host's (cucumber's `attach` is overloaded on Node's
 * types), which the runtime only hands over.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AttachmentFunction = (...args: any[]) => any;

/** A World's attachment functions, as cucumber's `World` takes them. */
export interface WorldAttachments {
  attach: AttachmentFunction;
  log: AttachmentFunction;
  link: AttachmentFunction;
}

/** What a World's class is made with: cucumber's `IWorldOptions`. */
export interface WorldOptions extends WorldAttachments {
  /** A clone of the run's world parameters (`RunOptions["worldParameters"]`), the scenario's own. */
  parameters: unknown;
}

/** A World's class (`setWorldConstructor`'s, or cucumber's `World`), made once per scenario. */
export type WorldConstructor = new (options: WorldOptions) => object;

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

/** Cucumber's API, as a host gives it. */
export interface CucumberApi {
  /** The World where the support code makes none (`setWorldConstructor`, `world`): cucumber's. */
  World: WorldConstructor;
  /** A `"@cucumber"` step's data table's class: cucumber's. */
  DataTable: new (table: PickleTable) => unknown;
  /**
   * A test case's World's `attach`, `log` and `link`, given how to record an attachment of its
   * own (a host that reads none records none: its functions do nothing).
   */
  attachments: (record: RecordAttachment) => WorldAttachments;
}
