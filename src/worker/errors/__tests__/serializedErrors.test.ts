import { expect, test } from "vitest";
import { thrownFor } from "../serializedErrors.ts";

const frame = { file: "/root/features/cart.feature", line: 4, column: 5 };

/** What a host throws for one failure, as a list (one error, or an AggregateError's members). */
const thrownOf = (value: unknown): Record<string, unknown>[] => {
  const thrown = thrownFor([{ value, frame }], "the scenario failed");
  return thrown instanceof AggregateError
    ? (thrown.errors as Record<string, unknown>[])
    : [thrown as Record<string, unknown>];
};

const messagesOf = (thrown: Record<string, unknown>[]) =>
  thrown.map(({ message }) => message);

test("an AggregateError's members at every depth: each a failure, depth first, each copy listing its members", () => {
  const error = new AggregateError(
    [new AggregateError([new Error("inner")], "nested"), new Error("outer")],
    "top",
  );
  const thrown = thrownOf(error);
  expect(messagesOf(thrown)).toEqual([
    "top\n\nCaused by errors:\n  AggregateError: nested\n  Error: outer",
    "nested\n\nCaused by errors:\n  Error: inner",
    "inner",
    "outer",
  ]);
  expect(thrown.some((copy) => "errors" in copy)).toBe(false);
  expect(thrown.every((copy) => !(copy instanceof AggregateError))).toBe(true);
  expect(
    thrown.every((copy) =>
      String(copy.stack).includes("/root/features/cart.feature:4:5"),
    ),
  ).toBe(true);
});

test("a cause that's an AggregateError: it stays the cause, listing its members, which follow as failures", () => {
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
  const cause = thrown[0]?.cause as Record<string, unknown>;
  expect(cause.message).toBe(
    "[ECONNREFUSED]\n\nCaused by errors:\n  Error: connect ECONNREFUSED ::1:59321\n  Error: connect ECONNREFUSED 127.0.0.1:59321",
  );
  expect("errors" in cause).toBe(false);
});

test("an AggregateError without a message: its count, then its list", () => {
  expect(
    messagesOf(thrownOf(new AggregateError([new Error("a"), new Error("b")]))),
  ).toEqual([
    "2 errors\n\nCaused by errors:\n  Error: a\n  Error: b",
    "a",
    "b",
  ]);
});

test("an AggregateError's copy: a V8 stack's header made `Name: message` again (a reporter printing `stack` shows the list), the step's frame after it; a Firefox or Safari stack left as it is", () => {
  const [head] = thrownOf(
    new AggregateError([new Error("first"), new Error("second")], "two failed"),
  );
  expect(String(head?.stack)).toMatch(
    /^AggregateError: two failed\n\nCaused by errors:\n {2}Error: first\n {2}Error: second\n {4}at .*cart\.feature:4:5\)?\n {4}at /,
  );
  const refused = new AggregateError([new Error("refused")]);
  Object.assign(refused, { code: "ECONNREFUSED" });
  const cause = thrownOf(new TypeError("fetch failed", { cause: refused }))[0]
    ?.cause as Record<string, unknown>;
  expect(String(cause.stack)).toMatch(
    /^AggregateError: \[ECONNREFUSED\]\n\nCaused by errors:\n {2}Error: refused\n {4}at /,
  );
  // A message that's its name's text: the header made again, not the name replaced.
  const named = new AggregateError([new Error("first")], "AggregateError");
  expect(String(thrownOf(named)[0]?.stack)).toMatch(
    /^AggregateError: AggregateError\n\nCaused by errors:\n {2}Error: first\n {4}at /,
  );
  const firefox = new AggregateError([new Error("first")], "two failed");
  firefox.stack = "@http://localhost/steps.ts:3:9\n";
  expect(thrownOf(firefox)[0]?.stack).toBe(
    "@/root/features/cart.feature:4:5\n@http://localhost/steps.ts:3:9\n",
  );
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
  expect(messagesOf(subclass)).toEqual([
    "invalid\n\nCaused by errors:\n  Error: first",
    "first",
  ]);
  expect(String(subclass[0]?.stack)).toMatch(
    /^ValidationError: invalid\n\nCaused by errors:\n {2}Error: first\n {4}at /,
  );
  const mixed = thrownOf(
    new ValidationError(["boom", new Error("real")], "mixed"),
  );
  expect(mixed[0]?.message).toBe(
    "mixed\n\nCaused by errors:\n  boom\n  Error: real",
  );
  const empty = thrownOf(new ValidationError([], ""));
  expect(messagesOf(empty)).toEqual(["0 errors"]);
  expect("errors" in (empty[0] ?? {})).toBe(false);
  // As a member: listed with its fallback too.
  expect(
    thrownOf(new AggregateError([new ValidationError([], "")], "top"))[0]
      ?.message,
  ).toBe("top\n\nCaused by errors:\n  ValidationError: 0 errors");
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
  expect(messagesOf(thrownOf(error))).toEqual([
    "loop\n\nCaused by errors:\n  Error: first\n  AggregateError: loop [Circular]",
    "first",
  ]);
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
  expect(messagesOf(thrown)).toContain(
    "b\n\nCaused by errors:\n  Error: shared",
  );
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
