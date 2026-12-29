import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { RuntimeError } from "../../../utils/errors.ts";
import { failureOf, rejectionOf } from "../failure.ts";

test.for([
  ["a string, as it is", "text", "text"],
  ["an object", { a: 1 }, "{ a: 1 }"],
  [
    "an object without a prototype",
    Object.assign(Object.create(null) as object, { code: 1 }),
    "{ code: 1 }",
  ],
  [
    "an object whose `toString` throws",
    {
      toString() {
        throw new Error("no text");
      },
    },
    "{ toString: [Function toString] }",
  ],
  ["a number", 42, "42"],
  ["a bigint", 10n, "10n"],
  ["`null`", null, "null"],
  ["`undefined`", undefined, "undefined"],
] as const)(
  "a thrown value that isn't an error, %s: its text the error, as cucumber's `util.format` shows it, an Error with it and the value its cause, the value the failure",
  ([, thrown, text]) => {
    expect(failureOf(thrown)).toEqual({
      error: text,
      asError: new Error(`Thrown value: ${text}`, { cause: thrown }),
      text: {
        message: `Error: ${text}`,
        exception: { type: "Error", message: text },
      },
      failure: { value: thrown },
    });
  },
);

test("an Error: as it is, one of another realm or made from Error's prototype too", () => {
  const foreign: unknown = runInNewContext(
    `Object.assign(new Error("no such file"), { code: "ENOENT" })`,
  );
  expect(foreign).not.toBeInstanceOf(Error);
  const old: unknown = Object.create(Error.prototype);
  for (const thrown of [new TypeError("bad"), foreign, old]) {
    const { error, asError, failure } = failureOf(thrown);
    expect(error).toBe(thrown);
    expect(asError).toBe(thrown);
    expect(failure.value).toBe(thrown);
  }
  expect(failureOf(new TypeError("bad")).text).toEqual({
    message: "TypeError: bad",
    exception: { type: "TypeError", message: "bad" },
  });
});

const throwingGetter = () => {
  throw new Error("no");
};
const revoked = () => {
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  return proxy;
};

test.for([
  [
    "an object with a getter that throws",
    Object.defineProperty({}, "total", {
      get: throwingGetter,
      enumerable: true,
    }),
    "no",
  ],
  [
    "an Error whose message throws",
    Object.defineProperty(new Error("x"), "message", { get: throwingGetter }),
    "no",
  ],
  [
    "an Error whose name is a Symbol",
    Object.assign(new Error("x"), { name: Symbol("n") }),
    "Cannot convert a Symbol value to a string",
  ],
  [
    "an Error without a prototype",
    Object.setPrototypeOf(new Error("x"), null) as unknown,
    "Cannot read properties of undefined (reading 'name')",
  ],
  [
    "a revoked proxy",
    revoked(),
    "Cannot perform 'getPrototypeOf' on a proxy that has been revoked",
  ],
] as const)(
  "%s: the user's error, its cause what reading it threw",
  ([, thrown, reason]) => {
    const { error, asError, text, failure } = failureOf(thrown);
    expect(error).toBeInstanceOf(RuntimeError);
    expect(asError).toBe(error);
    expect(error).toMatchObject({
      kind: "user",
      message: "the thrown value can't be turned into text",
      cause: { message: reason },
    });
    expect(failure.value).toBe(error);
    expect(text.message).toBe(
      "Error: the thrown value can't be turned into text",
    );
  },
);

test("a rejection's reason: as a thrown value, cucumber's error without one", () => {
  const error = new Error("bad");
  expect(rejectionOf(error)).toEqual(failureOf(error));
  for (const reason of [undefined, null]) {
    const outcome = rejectionOf(reason);
    expect(outcome.error).toEqual(
      new Error("Promise rejected without a reason"),
    );
    expect(outcome.failure.value).toBe(reason);
  }
});
