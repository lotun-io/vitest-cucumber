import { expect, test } from "vitest";
import { thrownFor } from "../serializedErrors.ts";

const frame = { file: "/root/features/cart.feature", line: 4, column: 5 };

/** What a host throws for one failure, as a list (one error, or an AggregateError's members). */
const thrownOf = (value: unknown): Record<string, unknown>[] => {
  const thrown = thrownFor([{ value, frame }], "scenario failed");
  return thrown instanceof AggregateError
    ? (thrown.errors as Record<string, unknown>[])
    : [thrown as Record<string, unknown>];
};

const messagesOf = (thrown: Record<string, unknown>[]) =>
  thrown.map(({ message }) => message);

/** `error`'s cause, as a record. */
const causeOf = (error: Record<string, unknown> | undefined) =>
  error?.cause as Record<string, unknown> | undefined;

/** The list an AggregateError's copy has as its cause: its message. */
const listOf = (error: Record<string, unknown> | undefined) =>
  causeOf(error)?.message;

test("an AggregateError's members at every depth: each a failure, depth first, each copy's cause the list of its members", () => {
  const error = new AggregateError(
    [new AggregateError([new Error("inner")], "nested"), new Error("outer")],
    "top",
  );
  const thrown = thrownOf(error);
  expect(messagesOf(thrown)).toEqual(["top", "nested", "inner", "outer"]);
  expect(listOf(thrown[0])).toBe("\n  AggregateError: nested\n  Error: outer");
  expect(listOf(thrown[1])).toBe("\n  Error: inner");
  expect(thrown.some((copy) => "errors" in copy)).toBe(false);
  expect(thrown.every((copy) => !(copy instanceof AggregateError))).toBe(true);
  expect(
    thrown.every((copy) =>
      String(copy.stack).includes("/root/features/cart.feature:4:5"),
    ),
  ).toBe(true);
});

test("the list: a cause named by its members' count (`Caused by: 1 error:`), without frames, the AggregateError's own cause after it; its copy's stack as it was", () => {
  const why = new Error("why");
  const [head] = thrownOf(
    new AggregateError([new Error("first")], "two failed", { cause: why }),
  );
  const list = causeOf(head);
  expect(list).toEqual({
    name: "1 error",
    message: "\n  Error: first",
    stack: "",
    cause: expect.objectContaining({ message: "why" }),
  });
  expect(String(head?.stack)).toMatch(
    /^AggregateError: two failed\n {4}at .*cart\.feature:4:5\)?\n {4}at /,
  );
});

test("a cause that's an AggregateError: it stays the cause, its list its cause, its members failures after its error", () => {
  const refused = new AggregateError(
    [
      new Error("connect ECONNREFUSED ::1:59321"),
      new Error("connect ECONNREFUSED 127.0.0.1:59321"),
    ],
    "",
  );
  Object.assign(refused, { code: "ECONNREFUSED" });
  const thrown = thrownOf(new TypeError("fetch failed", { cause: refused }));
  expect(messagesOf(thrown)).toEqual([
    "fetch failed",
    "connect ECONNREFUSED ::1:59321",
    "connect ECONNREFUSED 127.0.0.1:59321",
  ]);
  const cause = causeOf(thrown[0]);
  expect(cause?.message).toBe("[ECONNREFUSED]");
  expect(listOf(cause)).toBe(
    "\n  Error: connect ECONNREFUSED ::1:59321\n  Error: connect ECONNREFUSED 127.0.0.1:59321",
  );
  expect(cause && "errors" in cause).toBe(false);
});

test("an AggregateError without a message: its count, then its list", () => {
  const [head] = thrownOf(new AggregateError([new Error("a"), new Error("b")]));
  expect(head?.message).toBe("2 errors");
  expect(listOf(head)).toBe("\n  Error: a\n  Error: b");
});

test("an AggregateError told by the original (its copy has no class): a subclass with a name of its own, with errors or any values as members, or none; an error with an `errors` array of its own isn't one", () => {
  class ValidationError extends AggregateError {
    constructor(errors: unknown[], message: string) {
      super(errors, message);
      this.name = "ValidationError";
    }
  }
  const subclass = thrownOf(
    new ValidationError([new Error("first")], "invalid"),
  );
  expect(messagesOf(subclass)).toEqual(["invalid", "first"]);
  expect(listOf(subclass[0])).toBe("\n  Error: first");
  const mixed = thrownOf(
    new ValidationError(["boom", new Error("real")], "mixed"),
  );
  expect(listOf(mixed[0])).toBe("\n  boom\n  Error: real");
  const [empty = {}] = thrownOf(new ValidationError([], ""));
  expect(empty.message).toBe("0 errors");
  expect(["errors", "cause"].filter((key) => key in empty)).toEqual([]);
  // As a member: listed with its fallback too.
  expect(
    listOf(
      thrownOf(new AggregateError([new ValidationError([], "")], "top"))[0],
    ),
  ).toBe("\n  ValidationError: 0 errors");
  // A library's validation error (yup's shape): its own error, its `errors` left to Vitest.
  const yup = Object.assign(new Error("2 errors occurred"), {
    name: "ValidationError",
    errors: ["name is a required field", "age must be a number"],
  });
  const [copy] = thrownOf(yup);
  expect(copy?.message).toBe("2 errors occurred");
  expect(copy?.errors).toEqual([
    "name is a required field",
    "age must be a number",
  ]);
});

test("a cyclic cause: cut where it repeats, the repeated error its header and `[Circular]` as text", () => {
  const first = new Error("the order failed\nsecond line");
  const second = new Error("the cart didn't load", { cause: first });
  first.cause = second;
  const [copy] = thrownOf(first);
  const cause = copy?.cause as Record<string, unknown>;
  expect(cause.message).toBe("the cart didn't load");
  expect(cause.cause).toBe("Error: the order failed [Circular]");
});

test("a cyclic member: listed `[Circular]`, not spread again", () => {
  const error = new AggregateError([new Error("first")], "loop");
  error.errors.push(error);
  const thrown = thrownOf(error);
  expect(messagesOf(thrown)).toEqual(["loop", "first"]);
  expect(listOf(thrown[0])).toBe(
    "\n  Error: first\n  AggregateError: loop [Circular]",
  );
});

test("a member that isn't an error: listed as Vitest's `inspect` writes it (a cycle, a BigInt), text as it is", () => {
  const cyclic: Record<string, unknown> = { a: 1 };
  cyclic.self = cyclic;
  const [head] = thrownOf(
    new AggregateError([cyclic, { n: 1n }, "boom"], "values"),
  );
  expect(listOf(head)).toBe(
    "\n  { a: 1, self: [Circular] }\n  { n: 1n }\n  boom",
  );
});

test("a member shared by two aggregates: listed in both, spread once", () => {
  const shared = new Error("shared");
  const thrown = thrownOf(
    new AggregateError(
      [new AggregateError([shared], "a"), new AggregateError([shared], "b")],
      "top",
    ),
  );
  expect(
    messagesOf(thrown).filter((message) => message === "shared"),
  ).toHaveLength(1);
  expect(listOf(thrown.find(({ message }) => message === "b"))).toBe(
    "\n  Error: shared",
  );
});

test("an error without a stack (deleted, or not text): its copy's is its header, then its step's frame; its own untouched", () => {
  const deleted = new TypeError("card declined\nfor good");
  delete deleted.stack;
  const notText = Object.assign(new Error("no bank"), { stack: 7 });
  for (const [error, header] of [
    [deleted, "TypeError: card declined"],
    [notText, "Error: no bank"],
  ] as const) {
    const own: unknown = Reflect.get(error, "stack");
    const [copy] = thrownOf(error);
    expect(copy?.message).toBe(error.message);
    const [first, second, ...rest] = String(copy?.stack).split("\n");
    expect(first).toBe(header);
    expect(second).toContain("/root/features/cart.feature:4:5");
    expect(rest).toEqual([]);
    expect(Reflect.get(error, "stack")).toBe(own);
  }
});

test("the user's errors untouched", () => {
  const member = new Error("first");
  const error = new AggregateError([member], "two failed", {
    cause: new AggregateError([new Error("why")], "causes"),
  });
  thrownOf(error);
  expect(error.message).toBe("two failed");
  expect(error.errors).toEqual([member]);
  expect((error.cause as AggregateError).errors).toHaveLength(1);
  expect(member.stack).not.toContain("cart.feature");
});

test("an error that has its diff (made in Storybook's page): its copy keeps it, without `expected`, `actual` and `showDiff` (Vitest would diff their text again)", () => {
  const error = Object.assign(new Error("expected 2 to be 3"), {
    name: "AssertionError",
    actual: "2",
    expected: "3",
    showDiff: true,
    diff: "- Expected\n+ Received\n\n- 3\n+ 2",
  });
  const [copy] = thrownOf(error);
  expect(copy?.diff).toBe("- Expected\n+ Received\n\n- 3\n+ 2");
  expect(
    copy && ["actual", "expected", "showDiff"].filter((key) => key in copy),
  ).toEqual([]);
  expect(error.actual).toBe("2");
});

test("one without: its values the originals, for Vitest's diff", () => {
  const actual = new Set([1]);
  const error = Object.assign(new Error("expected sets to be equal"), {
    actual,
    expected: new Set([2]),
    showDiff: true,
  });
  const [copy] = thrownOf(error);
  expect(copy?.actual).toBe(actual);
  expect(copy?.showDiff).toBe(true);
});

test("an error whose own `toJSON` throws: the plugin's at its frames, its cause what that threw; the failures next to it as they are", () => {
  const error = Object.assign(new Error("the user's error"), {
    toJSON: () => {
      throw new Error("toJSON broke");
    },
  });
  const thrown = thrownFor(
    [{ value: error, frame }, { value: new Error("after failed too") }],
    "scenario failed",
  ) as AggregateError;
  const [first, second] = thrown.errors as Record<string, unknown>[];
  expect(first).toMatchObject({
    message: "[@lotun/vitest-cucumber] thrown value can't be shown",
    cause: { message: "toJSON broke" },
  });
  expect(String(first?.stack)).toMatch(
    /^Error: .* thrown value can't be shown\n {4}at .*cart\.feature:4:5\)?\n {4}at .*serializedErrors\.test\.ts/,
  );
  expect(second).toMatchObject({ message: "after failed too" });
});

test("a value that isn't an error whose `toJSON` throws: the same, without frames of its own", () => {
  const [thrown] = thrownOf({
    toJSON: () => {
      throw new Error("toJSON broke");
    },
  });
  expect(thrown).toMatchObject({
    message: "[@lotun/vitest-cucumber] thrown value can't be shown",
    cause: { message: "toJSON broke" },
  });
});
