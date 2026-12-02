// A World's types: what the runtime gives each test case's World (`../cucumber/world.ts`), cucumber
// 13.3.0's `IWorld` and `IWorldOptions` (`lib/support_code_library_builder/world.ts`) and its
// attachment functions (`lib/runtime/attachment_manager/index.ts`), written here: the runtime doesn't
// depend on `@cucumber/cucumber`. Binary data and streams are the standard types, not Node's: a
// `Buffer` is a `Uint8Array`, and a Node `Readable` an async iterable (`../cucumber/attachmentManager.ts`).

/** An attachment's media type and file name. */
export interface ICreateAttachmentOptions {
  mediaType: string;
  fileName?: string;
}

/** Binary data: a `Uint8Array` (a Node `Buffer` is one). */
export type AttachmentBytes = Uint8Array;

/** A stream of chunks: a web `ReadableStream`, or any async iterable (a Node `Readable` is one). */
export type AttachmentStream =
  ReadableStream<Uint8Array | string> | AsyncIterable<Uint8Array | string>;

/**
 * A World's `attach`, as cucumber's: text (its media type `text/plain` by default, `base64:…` for
 * base64 text), binary data or a stream (a media type required). A stream's attachment is made once
 * it ends: the promise, or with a callback, the callback.
 */
export interface ICreateAttachment {
  (data: string, mediaTypeOrOptions?: string | ICreateAttachmentOptions): void;
  (
    data: AttachmentBytes,
    mediaTypeOrOptions: string | ICreateAttachmentOptions,
  ): void;
  (
    data: AttachmentStream,
    mediaTypeOrOptions: string | ICreateAttachmentOptions,
  ): Promise<void>;
  (
    data: AttachmentStream,
    mediaTypeOrOptions: string | ICreateAttachmentOptions,
    callback: () => void,
  ): void;
}

/** A World's `log`: text, as cucumber's log attachment. */
export type ICreateLog = (text: string) => void;

/** A World's `link`: URLs, as cucumber's link attachment. */
export type ICreateLink = (...url: string[]) => void;

// The World's parameters and members, any as cucumber's own types have them: a step keeps whatever it
// wants on its World.
/* eslint-disable @typescript-eslint/no-explicit-any */

/** What a World is made with. */
export interface IWorldOptions<ParametersType = any> {
  attach: ICreateAttachment;
  log: ICreateLog;
  link: ICreateLink;
  parameters: ParametersType;
}

/** A World: cucumber's members, and whatever the steps keep on it. */
export interface IWorld<ParametersType = any> {
  readonly attach: ICreateAttachment;
  readonly log: ICreateLog;
  readonly link: ICreateLink;
  readonly parameters: ParametersType;
  [key: string]: any;
}
/* eslint-enable @typescript-eslint/no-explicit-any */
