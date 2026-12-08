import { describe, expect, test } from "vitest";
import {
  type ChainPrinter,
  detailsText,
  errorText,
  fallbackMessageOf,
  headerOf,
} from "../errorTree.ts";

/** What each print was given. */
const given: { error: object; codeFrame: boolean }[] = [];

/** The first error print was given. */
const firstGiven = () => {
  const [first] = given;
  if (first === undefined) {
    throw new Error("nothing was printed");
  }
  return first.error;
};

/**
 * A printer as Vitest's prints: the error's header, a frame line (to see every line's indent), a
 * code frame if asked, then each cause as a `Caused by:` block (one that isn't an object as text);
 * an `errors` it was given shown (Vitest dumps them); a chain that doesn't end, an error (Vitest's
 * `RangeError`).
 */
const print: ChainPrinter = (error, { codeFrame }) => {
  given.push({ error, codeFrame });
  const blocks: string[] = [];
  let current: unknown = error;
  let label = "";
  while (current !== undefined) {
    if (blocks.length > 20) {
      throw new Error("a cause chain that doesn't end");
    }
    if (typeof current !== "object" || current === null) {
      blocks.push(`${label}${String(current as string)}`);
      break;
    }
    const name = String(Reflect.get(current, "name"));
    const message = String(Reflect.get(current, "message"));
    blocks.push(
      [
        `${label}${name}: ${message}`,
        ` ❯ ${message || name}.ts:1:1`,
        ...(codeFrame && label === "" ? ["  | its code"] : []),
        ...("errors" in current ? ["Serialized Error: { errors }"] : []),
      ].join("\n"),
    );
    current = Reflect.get(current, "cause");
    label = "Caused by: ";
  }
  return Promise.resolve(`${blocks.join("\n\n")}\n`);
};

describe("errorText", () => {
  test("an error and its causes: Vitest's printing alone, in one call, its code frame its own", async () => {
    given.length = 0;
    const error = new Error("the order failed", {
      cause: new Error("the cart didn't load", { cause: "boom" }),
    });
    expect(await errorText(error, print)).toBe(
      [
        "Error: the order failed",
        " ❯ the order failed.ts:1:1",
        "  | its code",
        "",
        "Caused by: Error: the cart didn't load",
        " ❯ the cart didn't load.ts:1:1",
        "",
        "Caused by: boom",
      ].join("\n"),
    );
    expect(given).toHaveLength(1);
  });

  test("an AggregateError's members: under `Caused by:`, each printed the same way a level deeper, without a code frame", async () => {
    given.length = 0;
    const error = new AggregateError(
      [new Error("first", { cause: new Error("why first") }), "second"],
      "two failed",
    );
    expect(await errorText(error, print)).toBe(
      [
        "AggregateError: two failed",
        " ❯ two failed.ts:1:1",
        "  | its code",
        "",
        "Caused by:",
        "  Error: first",
        "   ❯ first.ts:1:1",
        "",
        "  Caused by: Error: why first",
        "   ❯ why first.ts:1:1",
        "",
        "  second",
      ].join("\n"),
    );
    expect(given.map(({ codeFrame }) => codeFrame)).toEqual([true, false]);
  });

  test("a member that's an AggregateError: its own members a level deeper still", async () => {
    const error = new AggregateError(
      [new AggregateError([new Error("inner")], "nested"), new Error("outer")],
      "top",
    );
    expect(await errorText(error, print)).toBe(
      [
        "AggregateError: top",
        " ❯ top.ts:1:1",
        "  | its code",
        "",
        "Caused by:",
        "  AggregateError: nested",
        "   ❯ nested.ts:1:1",
        "",
        "  Caused by:",
        "    Error: inner",
        "     ❯ inner.ts:1:1",
        "",
        "  Error: outer",
        "   ❯ outer.ts:1:1",
      ].join("\n"),
    );
  });

  test("a cause that's an AggregateError: Vitest's chain down to it, its members, then the rest of the chain", async () => {
    const refused = new AggregateError(
      [new Error("connect ECONNREFUSED ::1:59321")],
      "",
      { cause: new Error("the socket closed", { cause: "timeout" }) },
    );
    Object.assign(refused, { code: "ECONNREFUSED" });
    const error = new TypeError("fetch failed", { cause: refused });
    expect(await errorText(error, print)).toBe(
      [
        "TypeError: fetch failed",
        " ❯ fetch failed.ts:1:1",
        "  | its code",
        "",
        "Caused by: AggregateError: [ECONNREFUSED]",
        " ❯ [ECONNREFUSED].ts:1:1",
        "",
        "Caused by:",
        "  Error: connect ECONNREFUSED ::1:59321",
        "   ❯ connect ECONNREFUSED ::1:59321.ts:1:1",
        "",
        "Caused by: Error: the socket closed",
        " ❯ the socket closed.ts:1:1",
        "",
        "Caused by: timeout",
      ].join("\n"),
    );
  });

  test("an AggregateError with a cause: its members first, then its cause", async () => {
    const error = new AggregateError([new Error("first")], "two failed", {
      cause: new Error("the cart didn't load"),
    });
    expect(await errorText(error, print)).toBe(
      [
        "AggregateError: two failed",
        " ❯ two failed.ts:1:1",
        "  | its code",
        "",
        "Caused by:",
        "  Error: first",
        "   ❯ first.ts:1:1",
        "",
        "Caused by: Error: the cart didn't load",
        " ❯ the cart didn't load.ts:1:1",
      ].join("\n"),
    );
  });

  test("a cycle through `cause`: the repeated error its header and `[Circular]`, as Vitest prints a cause that's text", async () => {
    const first = new Error("the order failed\nsecond line");
    const second = new Error("the cart didn't load", { cause: first });
    first.cause = second;
    expect(await errorText(first, print)).toMatch(
      /\n\nCaused by: Error: the order failed \[Circular\]$/,
    );
    const own = new Error("its own cause");
    own.cause = own;
    expect(await errorText(own, print)).toBe(
      "Error: its own cause\n ❯ its own cause.ts:1:1\n  | its code\n\nCaused by: Error: its own cause [Circular]",
    );
  });

  test("a cycle through `errors` or past a cut: `[Circular]` too", async () => {
    const error = new AggregateError([new Error("first")], "loop");
    error.errors.push(error);
    expect(await errorText(error, print)).toBe(
      [
        "AggregateError: loop",
        " ❯ loop.ts:1:1",
        "  | its code",
        "",
        "Caused by:",
        "  Error: first",
        "   ❯ first.ts:1:1",
        "",
        "  AggregateError: loop [Circular]",
      ].join("\n"),
    );
    const top = new Error("top");
    top.cause = new AggregateError(
      [new Error("member", { cause: top })],
      "agg",
    );
    expect(await errorText(top, print)).toContain(
      "  Caused by: Error: top [Circular]",
    );
  });

  test("an AggregateError told by the original (its copy has no class): a subclass's members printed, its empty message its fallback", async () => {
    class ValidationError extends AggregateError {
      constructor(errors: unknown[], message: string) {
        super(errors, message);
        this.name = "ValidationError";
      }
    }
    expect(
      await errorText(
        new ValidationError([new Error("first")], "invalid"),
        print,
      ),
    ).toBe(
      [
        "ValidationError: invalid",
        " ❯ invalid.ts:1:1",
        "  | its code",
        "",
        "Caused by:",
        "  Error: first",
        "   ❯ first.ts:1:1",
      ].join("\n"),
    );
    given.length = 0;
    await errorText(new ValidationError([], ""), print);
    expect(Reflect.get(firstGiven(), "message")).toBe("0 errors");
  });

  test("a member or a cause that isn't an error: as Vitest's `inspect` writes it (a cycle, a BigInt), text as it is", async () => {
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic.self = cyclic;
    expect(
      await errorText(
        new AggregateError([cyclic, { n: 1n }, "boom"], "values"),
        print,
      ),
    ).toMatch(
      /\n\nCaused by:\n {2}\{ a: 1, self: \[Circular\] \}\n\n {2}\{ n: 1n \}\n\n {2}boom$/,
    );
  });

  test("a member shared by two aggregates: printed in both (no cycle)", async () => {
    const shared = new Error("shared");
    const error = new AggregateError(
      [new AggregateError([shared], "a"), new AggregateError([shared], "b")],
      "top",
    );
    expect(
      (await errorText(error, print)).match(/Error: shared/g),
    ).toHaveLength(2);
  });

  test("an AggregateError without a message: its code in brackets, else its count; any other error as it is", async () => {
    given.length = 0;
    await errorText(
      new AggregateError([new Error("a"), new Error("b")]),
      print,
    );
    expect(Reflect.get(firstGiven(), "message")).toBe("2 errors");
    given.length = 0;
    await errorText(new Error(), print);
    expect(Reflect.get(firstGiven(), "message")).toBe("");
  });

  test("the printer's error: its serialized copy (a plain object), its `errors` left out, its name, stack and the rest kept, the original untouched", async () => {
    given.length = 0;
    const cause = new Error("why");
    const error = new AggregateError([new Error("member")], "top", { cause });
    Object.assign(error, { diff: "- 3\n+ 2" });
    await errorText(error, print);
    const copy = firstGiven();
    expect(copy).not.toBe(error);
    expect(copy).not.toBeInstanceOf(Error);
    expect("errors" in copy).toBe(false);
    expect("cause" in copy).toBe(false);
    expect(Reflect.get(copy, "name")).toBe("AggregateError");
    expect(Reflect.get(copy, "stack")).toBe(error.stack);
    expect(Reflect.get(copy, "diff")).toBe("- 3\n+ 2");
    expect(error.errors).toHaveLength(1);
    expect(error.cause).toBe(cause);
  });

  test("an error from elsewhere (a serialized one: a plain object with a stack), and a value that's no error", async () => {
    const serialized = {
      name: "Error",
      message: "the cart is empty",
      stack: "Error: the cart is empty\n    at steps.ts:1:1",
      cause: { name: "TypeError", message: "why", stack: "TypeError: why" },
    };
    expect(await errorText(serialized, print)).toBe(
      "Error: the cart is empty\n ❯ the cart is empty.ts:1:1\n  | its code\n\nCaused by: TypeError: why\n ❯ why.ts:1:1",
    );
    expect(await errorText("boom", print)).toBe("boom");
  });
});

describe("detailsText", () => {
  test("what follows the error's own text: its cause, its members; none: empty", async () => {
    expect(
      await detailsText(
        new Error("the order failed", { cause: new Error("why") }),
        print,
      ),
    ).toBe("Caused by: Error: why\n ❯ why.ts:1:1");
    expect(
      await detailsText(
        new AggregateError([new Error("first")], "two failed", {
          cause: "why",
        }),
        print,
      ),
    ).toBe("Caused by:\n  Error: first\n   ❯ first.ts:1:1\n\nCaused by: why");
    expect(await detailsText(new Error("alone"), print)).toBe("");
    expect(await detailsText("not an error", print)).toBe("");
  });
});

describe("headers", () => {
  test("`Name: <first line>`, or the name alone, or an AggregateError's fallback", () => {
    expect(headerOf(new TypeError("first\nsecond"))).toBe("TypeError: first");
    expect(headerOf(new Error())).toBe("Error");
    expect(headerOf(new AggregateError([new Error("a")]))).toBe(
      "AggregateError: 1 error",
    );
    expect(
      fallbackMessageOf(new AggregateError([], "has one")),
    ).toBeUndefined();
    expect(fallbackMessageOf(new Error())).toBeUndefined();
    expect(
      fallbackMessageOf(Object.assign(new AggregateError([]), { code: 7 })),
    ).toBe("[7]");
  });
});
