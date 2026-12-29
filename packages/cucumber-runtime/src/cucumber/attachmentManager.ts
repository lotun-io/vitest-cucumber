// The `attach`, `log` and `link` of a World cucumber's convention makes (`managerOf`, given to the
// World by `./world.ts`' `worldMaker`: cucumber's settings, a `setWorldConstructor` call's):
// cucumber's attachment manager, on its test case's `attach` (which emits each attachment as
// cucumber's message, only while its step or hook runs: `../runner/scenario/testStepResults.ts`). No `Buffer`, no
// `node:stream`.
//
// A copy of cucumber 13.3.0's `lib/runtime/attachment_manager/index.ts` (its `value_checker`'s
// `doesNotHaveValue` as `== null`), its branches on the standard types: text (binary data as a
// base64 string, its media type `base64:…`); binary data, a `Uint8Array` (cucumber's `Buffer`
// branch: a `Buffer` is one); a stream (cucumber's: a Node `Readable`, here any async iterable, a
// `Readable` among them, or a web `ReadableStream`), read to its end, then as binary data. Each
// attachment goes to `onAttachment` as cucumber's runtime gets it. Options given as an object are
// copied, not completed in place. Anywhere.
import { AttachmentContentEncoding } from "@cucumber/messages";
import type { RecordAttachment } from "../types/attachments.ts";

/**
 * A World's attachment function: its types cucumber's (`attach` is overloaded on Node's types),
 * which the kit only hands over.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AttachmentFunction = (...args: any[]) => any;

/** A World's attachment functions, as cucumber's `World` takes them. */
export interface WorldAttachments {
  attach: AttachmentFunction;
  log: AttachmentFunction;
  link: AttachmentFunction;
}

/** An attachment's media type and file name. */
interface ICreateAttachmentOptions {
  mediaType: string;
  fileName?: string;
}

/** A stream of chunks: a web `ReadableStream`, or any async iterable (a Node `Readable` is one). */
type AttachmentStream =
  ReadableStream<Uint8Array | string> | AsyncIterable<Uint8Array | string>;

const BASE64 = AttachmentContentEncoding.BASE64;
const IDENTITY = AttachmentContentEncoding.IDENTITY;

interface IAttachmentMedia {
  encoding: AttachmentContentEncoding;
  contentType: string;
}

/** An attachment as the runtime emits it. */
export interface IAttachment {
  data: string;
  media: IAttachmentMedia;
  fileName?: string;
}

type IAttachFunction = (attachment: IAttachment) => void;

/** Whether `data` is bytes: a `Uint8Array` or a `Buffer`, another realm's (an iframe, a `vm`) too. */
const isBytes = (data: unknown): data is Uint8Array =>
  Object.prototype.toString.call(data) === "[object Uint8Array]";

/** Whether `data` is a stream: a web `ReadableStream`, or any async iterable (a Node `Readable`). */
const isStream = (data: unknown): data is AttachmentStream =>
  typeof data === "object" &&
  data !== null &&
  (Symbol.asyncIterator in data ||
    ("getReader" in data && typeof data.getReader === "function"));

/** A stream's chunks, each as bytes (a string chunk, a stream with an encoding's, as UTF-8). */
async function* chunksOf(stream: AttachmentStream) {
  const encoder = new TextEncoder();
  const bytes = (chunk: Uint8Array | string) =>
    typeof chunk === "string" ? encoder.encode(chunk) : chunk;
  // A web stream read by its reader: not every engine makes one async iterable yet (its type says
  // it is).
  if (!(Symbol.asyncIterator in stream)) {
    const reader = (stream as ReadableStream<Uint8Array | string>).getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          return;
        }
        yield bytes(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  for await (const chunk of stream) {
    yield bytes(chunk);
  }
}

/** `chunks` as one array of bytes. */
const concat = (chunks: readonly Uint8Array[]) => {
  const all = new Uint8Array(
    chunks.reduce((sum, { length }) => sum + length, 0),
  );
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.length;
  }
  return all;
};

/** `bytes` as base64, as a `Buffer`'s `toString("base64")` gives them. */
const base64Of = (bytes: Uint8Array) => {
  // `btoa` takes a binary string: built a slice at a time, an argument list has a limit.
  let binary = "";
  const slice = 0x8000;
  for (let start = 0; start < bytes.length; start += slice) {
    binary += String.fromCharCode(...bytes.subarray(start, start + slice));
  }
  return btoa(binary);
};

export class AttachmentManager {
  private readonly onAttachment: IAttachFunction;

  constructor(onAttachment: IAttachFunction) {
    this.onAttachment = onAttachment;
  }

  log(text: string): void | Promise<void> {
    return this.create(text, "text/x.cucumber.log+plain");
  }

  link(...url: string[]): void | Promise<void> {
    return this.create(url.join("\n"), "text/uri-list");
  }

  create(
    data: unknown,
    mediaTypeOrOptions?: string | ICreateAttachmentOptions,
    callback?: () => void,
  ): void | Promise<void> {
    const options = normaliseOptions(mediaTypeOrOptions);
    if (isBytes(data)) {
      if (options.mediaType == null) {
        throw Error("Buffer attachments must specify a media type");
      }
      this.createBufferAttachment(data, options.mediaType, options.fileName);
    } else if (isStream(data)) {
      if (options.mediaType == null) {
        throw Error("Stream attachments must specify a media type");
      }
      return this.createStreamAttachment(
        data,
        options.mediaType,
        options.fileName,
        callback,
      );
    } else if (typeof data === "string") {
      options.mediaType ??= "text/plain";
      if (options.mediaType.startsWith("base64:")) {
        this.createStringAttachment(
          data,
          {
            encoding: BASE64,
            contentType: options.mediaType.replace("base64:", ""),
          },
          options.fileName,
        );
      } else {
        this.createStringAttachment(
          data,
          {
            encoding: IDENTITY,
            contentType: options.mediaType,
          },
          options.fileName,
        );
      }
    } else {
      throw Error(
        "Invalid attachment data: must be a buffer, readable stream, or string",
      );
    }
  }

  createBufferAttachment(
    data: Uint8Array,
    mediaType: string,
    fileName?: string,
  ): void {
    this.createStringAttachment(
      base64Of(data),
      { encoding: BASE64, contentType: mediaType },
      fileName,
    );
  }

  createStreamAttachment(
    data: AttachmentStream,
    mediaType: string,
    fileName?: string,
    callback?: () => void,
  ): void | Promise<void> {
    // Read at once, as cucumber starts reading in the call (`Array.fromAsync` starts iterating
    // as it's called: a flowing stream's chunks don't go by).
    const promise = Array.fromAsync(chunksOf(data)).then((chunks) => {
      this.createBufferAttachment(concat(chunks), mediaType, fileName);
    });
    if (callback != null) {
      void promise.then(callback, callback);
    } else {
      return promise;
    }
  }

  createStringAttachment(
    data: string,
    media: IAttachmentMedia,
    fileName?: string,
  ): void {
    this.onAttachment({
      data,
      media,
      ...(fileName ? { fileName } : {}),
    });
  }
}

function normaliseOptions(
  mediaTypeOrOptions?: string | ICreateAttachmentOptions,
): Partial<ICreateAttachmentOptions> {
  if (!mediaTypeOrOptions) {
    return {};
  }
  if (typeof mediaTypeOrOptions === "string") {
    return {
      mediaType: mediaTypeOrOptions,
    };
  }
  return { ...mediaTypeOrOptions };
}

/** A World's attachment functions, cucumber's, recording each attachment with `record`. */
export const managerOf = (record: RecordAttachment): WorldAttachments => {
  const manager = new AttachmentManager(({ data, media, fileName }) => {
    record({
      body: data,
      contentEncoding: media.encoding,
      mediaType: media.contentType,
      ...(fileName !== undefined && { fileName }),
    });
  });
  return {
    attach: manager.create.bind(manager),
    log: manager.log.bind(manager),
    link: manager.link.bind(manager),
  };
};
