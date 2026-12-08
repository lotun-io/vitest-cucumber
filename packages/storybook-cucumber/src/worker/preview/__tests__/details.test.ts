import type { ChainPrinter } from "@lotun/vitest-cucumber/internal/platform";
import { expect, test, vi } from "vitest";
import { withDetails } from "../details.ts";

/** A printer as Vitest's, shortened: an error's header and a frame. */
const print: ChainPrinter = (error) =>
  Promise.resolve(
    `${String(Reflect.get(error, "name"))}: ${String(Reflect.get(error, "message"))}\n ❯ steps.ts:1:1`,
  );

test("an AggregateError: its members and its cause after its message and a blank line, a blank line after them; in its V8 stack's header too, its frames kept", async () => {
  const error = new AggregateError(
    [new Error("first"), new TypeError("second")],
    "two failed",
    { cause: new Error("why") },
  );
  const frames = error.stack?.split("\n").slice(1).join("\n");
  await withDetails(error, print);
  const message = [
    "two failed",
    "",
    "Caused by errors:",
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
  expect(error.message).toBe(message);
  expect(error.stack).toBe(`AggregateError: ${message}\n${String(frames)}`);
});

test("an error with a multi-line message: its header made again, the whole message in it", async () => {
  const error = new Error("the order failed\nits second line", {
    cause: new Error("why"),
  });
  await withDetails(error, print);
  expect(error.stack).toMatch(
    /^Error: the order failed\nits second line\n\nCaused by: Error: why\n ❯ steps.ts:1:1\n\n {4}at /,
  );
});

test("an AggregateError without a message: its fallback first, in its header too", async () => {
  const error = new AggregateError([new Error("a"), new Error("b")]);
  await withDetails(error, print);
  expect(error.message).toMatch(/^2 errors\n\nCaused by errors:\n {2}Error: a/);
  expect(error.stack).toMatch(/^AggregateError: 2 errors\n\nCaused by errors:/);
});

test("a Firefox or Safari stack (no header) and an empty one are left as they are", async () => {
  const firefox = new Error("boom", { cause: new Error("why") });
  firefox.stack = "step@http://localhost/steps.ts:1:1\n";
  await withDetails(firefox, print);
  expect(firefox.message).toContain("Caused by: Error: why");
  expect(firefox.stack).toBe("step@http://localhost/steps.ts:1:1\n");
  const empty = new AggregateError([new Error("a")], "one failed");
  empty.stack = "";
  await withDetails(empty, print);
  expect(empty.message).toContain("Caused by errors:");
  expect(empty.stack).toBe("");
});

test("once per error (a BeforeAll failure is thrown for each story); an error without details, or a value that isn't one, untouched", async () => {
  const printing = vi.fn(print);
  const error = new Error("boom", { cause: new Error("why") });
  await withDetails(error, printing);
  const { message, stack } = error;
  await withDetails(error, printing);
  expect(printing).toHaveBeenCalledTimes(1);
  expect([error.message, error.stack]).toEqual([message, stack]);
  const alone = new Error("alone");
  const aloneStack = alone.stack;
  await withDetails(alone, print);
  expect([alone.message, alone.stack]).toEqual(["alone", aloneStack]);
  await expect(withDetails("boom", print)).resolves.toBeUndefined();
});
