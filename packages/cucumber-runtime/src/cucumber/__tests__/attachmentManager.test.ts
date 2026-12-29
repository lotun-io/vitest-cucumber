import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import { AttachmentManager, type IAttachment } from "../attachmentManager.ts";

/** A manager and what it attached. */
const managed = () => {
  const attachments: IAttachment[] = [];
  const manager = new AttachmentManager((attachment) => {
    attachments.push(attachment);
  });
  return { manager, attachments };
};

const base64 = (text: string) => Buffer.from(text).toString("base64");

/** An async iterable of string chunks. */
async function* strings() {
  yield "str";
  yield "eam";
}

/** An async iterable that fails after its first chunk. */
async function* failing() {
  yield "x";
  throw new Error("stream failed");
}

describe("text", () => {
  test("as it is, `text/plain` by default; `base64:` is base64 text", () => {
    const { manager, attachments } = managed();
    manager.create("hello");
    manager.create("aGk=", {
      mediaType: "base64:image/png",
      fileName: "a.png",
    });
    manager.log("a log");
    manager.link("https://a.example", "https://b.example");
    expect(attachments).toEqual([
      {
        data: "hello",
        media: { encoding: "IDENTITY", contentType: "text/plain" },
      },
      {
        data: "aGk=",
        media: { encoding: "BASE64", contentType: "image/png" },
        fileName: "a.png",
      },
      {
        data: "a log",
        media: {
          encoding: "IDENTITY",
          contentType: "text/x.cucumber.log+plain",
        },
      },
      {
        data: "https://a.example\nhttps://b.example",
        media: { encoding: "IDENTITY", contentType: "text/uri-list" },
      },
    ]);
  });

  test("options given as an object aren't completed in place", () => {
    const { manager } = managed();
    const options = { mediaType: "text/plain" } as {
      mediaType: string;
      fileName?: string;
    };
    manager.create("x", options);
    expect(options).toEqual({ mediaType: "text/plain" });
  });
});

describe("binary data", () => {
  test("a `Uint8Array` and a `Buffer`, as base64", () => {
    const { manager, attachments } = managed();
    manager.create(
      new TextEncoder().encode("bytes"),
      "application/octet-stream",
    );
    manager.create(Buffer.from("buffer"), "application/octet-stream");
    expect(attachments.map(({ data }) => data)).toEqual([
      base64("bytes"),
      base64("buffer"),
    ]);
  });

  test("another realm's `Uint8Array`: as one of ours", () => {
    const { manager, attachments } = managed();
    const bytes: unknown = runInNewContext("new Uint8Array([104, 105])");
    expect(bytes).not.toBeInstanceOf(Uint8Array);
    manager.create(bytes, "application/octet-stream");
    expect(attachments).toEqual([
      {
        data: base64("hi"),
        media: { encoding: "BASE64", contentType: "application/octet-stream" },
      },
    ]);
  });

  test("more than one slice of `btoa`'s binary string: what a `Buffer` gives", () => {
    const { manager, attachments } = managed();
    const bytes = Uint8Array.from(
      { length: 100_003 },
      (_, index) => index % 256,
    );
    manager.create(bytes, "application/octet-stream");
    expect(attachments[0]?.data).toBe(Buffer.from(bytes).toString("base64"));
  });

  test("without a media type: cucumber's error", () => {
    const { manager } = managed();
    expect(() => {
      manager.create(new Uint8Array([1]));
    }).toThrow("Buffer attachments must specify a media type");
  });
});

describe("a stream: its whole content, as base64, once it ended", () => {
  test.for([
    {
      kind: "a Node `Readable`",
      stream: () => Readable.from([Buffer.from("str"), Buffer.from("eam")]),
    },
    {
      kind: "a web `ReadableStream`",
      stream: () =>
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("str"));
            controller.enqueue(new TextEncoder().encode("eam"));
            controller.close();
          },
        }),
    },
    {
      kind: "an async iterable of strings",
      stream: strings,
    },
  ])("$kind", async ({ stream }) => {
    const { manager, attachments } = managed();
    await manager.create(stream(), "text/plain");
    expect(attachments).toEqual([
      {
        data: base64("stream"),
        media: { encoding: "BASE64", contentType: "text/plain" },
      },
    ]);
  });

  test("a web stream without async iteration (as some engines have it): read by its reader", async () => {
    const { manager, attachments } = managed();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("read"));
        controller.close();
      },
    });
    // Its reader alone: no async iteration.
    const readerOnly = { getReader: () => stream.getReader() };
    await manager.create(readerOnly, "text/plain");
    expect(attachments[0]?.data).toBe(base64("read"));
  });

  test("with a callback: no promise, the callback once attached", async () => {
    const { manager, attachments } = managed();
    const { promise, resolve } = Promise.withResolvers<unknown>();
    const returned = manager.create(Readable.from(["x"]), "text/plain", () => {
      resolve(undefined);
    });
    expect(returned).toBeUndefined();
    await promise;
    expect(attachments).toHaveLength(1);
  });

  test("a stream that fails: its error", async () => {
    const { manager } = managed();
    await expect(manager.create(failing(), "text/plain")).rejects.toThrow(
      "stream failed",
    );
  });

  test("without a media type: cucumber's error", () => {
    const { manager } = managed();
    expect(() => {
      manager.create(Readable.from(["x"]));
    }).toThrow("Stream attachments must specify a media type");
  });
});

test("anything else: cucumber's error", () => {
  const { manager } = managed();
  expect(() => {
    manager.create(42, "text/plain");
  }).toThrow(
    "Invalid attachment data: must be a buffer, readable stream, or string",
  );
});
