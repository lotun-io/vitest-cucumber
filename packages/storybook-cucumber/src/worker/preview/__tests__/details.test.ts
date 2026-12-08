import type { ChainPrinter } from "@lotun/vitest-cucumber/internal/platform";
import { expect, test } from "vitest";
import { withDetails } from "../details.ts";

/** A printer as Vitest's, shortened: an error's header and a frame. */
const print: ChainPrinter = (error) =>
  Promise.resolve(
    `${String(Reflect.get(error, "name"))}: ${String(Reflect.get(error, "message"))}\n ❯ steps.ts:1:1`,
  );

/** What `withDetails` returned, as an error. */
const detailed = async (error: Error) =>
  (await withDetails(error, print)) as Error;

test("an AggregateError: a copy, its members and its cause after its message and a blank line, a blank line after them; in its V8 stack's header too, its frames kept; the original untouched", async () => {
  const error = new AggregateError(
    [new Error("first"), new TypeError("second")],
    "two failed",
    { cause: new Error("why") },
  );
  const { stack } = error;
  const frames = stack?.split("\n").slice(1).join("\n");
  const thrown = await detailed(error);
  const message = [
    "two failed",
    "",
    "Caused by:",
    "  Error: first",
    "   ❯ steps.ts:1:1",
    "",
    "  TypeError: second",
    "   ❯ steps.ts:1:1",
    "",
    "Caused by: Error: why",
    " ❯ steps.ts:1:1",
    "",
  ].join("\n");
  expect(thrown).not.toBe(error);
  expect(thrown).toBeInstanceOf(Error);
  expect(thrown.name).toBe("AggregateError");
  expect(thrown.message).toBe(message);
  expect(thrown.stack).toBe(`AggregateError: ${message}\n${String(frames)}`);
  expect([error.message, error.stack]).toEqual(["two failed", stack]);
});

test("an error with a multi-line message: its header made again, the whole message in it", async () => {
  const error = new Error("the order failed\nits second line", {
    cause: new Error("why"),
  });
  expect((await detailed(error)).stack).toMatch(
    /^Error: the order failed\nits second line\n\nCaused by: Error: why\n ❯ steps.ts:1:1\n\n {4}at /,
  );
});

test("an AggregateError without a message: its fallback first, in its header too", async () => {
  const thrown = await detailed(
    new AggregateError([new Error("a"), new Error("b")]),
  );
  expect(thrown.message).toMatch(/^2 errors\n\nCaused by:\n {2}Error: a/);
  expect(thrown.stack).toMatch(/^AggregateError: 2 errors\n\nCaused by:/);
});

test("a Firefox or Safari stack (no header) and an empty one are left as they are", async () => {
  const firefox = new Error("boom", { cause: new Error("why") });
  firefox.stack = "step@http://localhost/steps.ts:1:1\n";
  const thrownFirefox = await detailed(firefox);
  expect(thrownFirefox.message).toContain("Caused by: Error: why");
  expect(thrownFirefox.stack).toBe("step@http://localhost/steps.ts:1:1\n");
  const empty = new AggregateError([new Error("a")], "one failed");
  empty.stack = "";
  const thrownEmpty = await detailed(empty);
  expect(thrownEmpty.message).toContain("Caused by:");
  expect(thrownEmpty.stack).toBe("");
});

test("an error without details, or a value that isn't one: itself; an error with details: a new copy each call", async () => {
  const alone = new Error("alone");
  expect(await withDetails(alone, print)).toBe(alone);
  expect(await withDetails("boom", print)).toBe("boom");
  const error = new Error("boom", { cause: new Error("why") });
  const first = await detailed(error);
  const second = await detailed(error);
  expect(second).not.toBe(first);
  expect(second.message).toBe(first.message);
  expect(error.message).toBe("boom");
});
