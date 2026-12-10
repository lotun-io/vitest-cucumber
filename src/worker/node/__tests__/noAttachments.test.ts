import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import { expect, test } from "vitest";
import { noAttachments } from "../noAttachments.ts";

test("nothing made, nothing checked; a stream's promise resolved, its callback called later, the stream unread", async () => {
  const { attach, log, link } = noAttachments;
  let read = false;
  const stream = new Readable({
    read() {
      read = true;
      this.push(null);
    },
  });
  const events: string[] = [];
  events.push(`log ${String(log("hello"))}`);
  events.push(`link ${String(link("https://example.com"))}`);
  // Cucumber's manager throws at both (no media type, not attachable data).
  events.push(
    `bytes ${String((attach as (data: unknown) => unknown)(Buffer.from("x")))}`,
  );
  events.push(`number ${String((attach as (data: unknown) => unknown)(1))}`);
  const promise = attach(stream, "text/plain");
  events.push(`stream ${String(promise instanceof Promise)}`);
  await promise;
  await new Promise<void>((resolve) => {
    events.push(
      `callback returns ${String(
        attach(stream, "text/plain", () => {
          events.push("callback called");
          resolve();
        }),
      )}`,
    );
    events.push("after the call");
  });
  expect(events).toEqual([
    "log undefined",
    "link undefined",
    "bytes undefined",
    "number undefined",
    "stream true",
    "callback returns undefined",
    "after the call",
    "callback called",
  ]);
  expect(read).toBe(false);
});
