import type { ChainPrinter } from "@lotun/vitest-cucumber/internal/platform";
import { expect, test } from "vitest";
import { withDetails } from "../details.ts";
import { diffedPrinter, rawPrinter } from "../print.ts";

const v8Frames = [
  "    at Object.<anonymous> (http://localhost:6006/assets/steps-D1.js:1:200)",
  "    at run (http://localhost:6006/assets/runtime-B2.js:3:40)",
];

test("the page's own printer: each error's name and message, its stack's frames as they are, its diff without colours, then its causes, a text one as it is", async () => {
  const text = await rawPrinter(
    {
      name: "AssertionError",
      message: "expected 2 to be 3",
      stack: ["AssertionError: an old message", ...v8Frames].join("\n"),
      diff: "\u001b[32m- Expected\u001b[39m\n\u001b[31m+ Received\u001b[39m\n\n\u001b[32m- 3\u001b[39m\n\u001b[31m+ 2\u001b[39m",
      cause: {
        name: "Error",
        message: "the cart didn't load",
        stack: ["Error: the cart didn't load", v8Frames[1]].join("\n"),
        cause: "Error: the order failed [Circular]",
      },
    },
    { codeFrame: true },
  );
  expect(text).toBe(
    [
      "AssertionError: expected 2 to be 3",
      ...v8Frames,
      "",
      "- Expected\n+ Received\n\n- 3\n+ 2",
      "",
      "Caused by: Error: the cart didn't load",
      v8Frames[1],
      "",
      "Caused by: Error: the order failed [Circular]",
    ].join("\n"),
  );
});

test("a Firefox or Safari stack (no header): its name and message above its frames; no stack, no message: its name alone", async () => {
  expect(
    await rawPrinter(
      {
        name: "Error",
        message: "boom",
        stack: "run@http://localhost:6006/assets/steps-D1.js:1:200\n",
      },
      { codeFrame: false },
    ),
  ).toBe("Error: boom\nrun@http://localhost:6006/assets/steps-D1.js:1:200");
  expect(
    await rawPrinter({ name: "TypeError", message: "" }, { codeFrame: false }),
  ).toBe("TypeError");
});

test("a static build's AggregateError (no stack): its members printed by the page into its message", async () => {
  const first = new Error("first");
  first.stack = ["Error: first", ...v8Frames].join("\n");
  const error = new AggregateError(
    [first, new Error("the After hook failed")],
    "the scenario failed with 2 errors",
  );
  error.stack = "";
  const thrown = (await withDetails(error, rawPrinter)) as Error;
  expect(thrown.message).toMatch(
    /^the scenario failed with 2 errors\n\nCaused by:\n {2}Error: first\n {6}at Object\.<anonymous> \(http:\/\/localhost:6006\/assets\/steps-D1\.js:1:200\)\n/,
  );
  expect(thrown.message).toContain("\n\n  Error: the After hook failed\n");
  expect(thrown.stack).toBe("");
  expect(error.message).toBe("the scenario failed with 2 errors");
});

test("the preview's printing: each error's diff made in the page from its values (`diffOf`), the printer given the diff and no values (the dev server gets JSON); the user's errors untouched", async () => {
  const assertion = () =>
    Object.assign(new Error("expected 2 to be 3"), {
      name: "AssertionError",
      actual: new Set([2]),
      expected: new Set([3]),
      showDiff: true,
    });
  const member = assertion();
  const cause = assertion();
  const error = new AggregateError(
    [member, new Error("plain")],
    "the scenario failed with 2 errors",
    { cause },
  );
  error.stack = "";
  const given: object[] = [];
  const print: ChainPrinter = (each, options) => {
    for (let link: unknown = each; typeof link === "object" && link;) {
      given.push({ ...link });
      link = Reflect.get(link, "cause");
    }
    return rawPrinter(each, options);
  };
  const { message } = (await withDetails(error, diffedPrinter(print))) as Error;
  expect(message).toMatch(
    /\n {2}AssertionError: expected 2 to be 3\n[^]*\n\n {2}- Expected\n {2}\+ Received\n\n {2} {2}Set \{\n {2}- {3}3,\n {2}\+ {3}2,\n {2} {2}\}\n/,
  );
  expect(message).toMatch(
    /\n\nCaused by: AssertionError: expected 2 to be 3\n[^]*\n\n- Expected\n\+ Received\n\n {2}Set \{\n- {3}3,\n\+ {3}2,\n {2}\}\n/,
  );
  expect(
    given.flatMap((each) =>
      ["actual", "expected", "showDiff"].filter((key) => key in each),
    ),
  ).toEqual([]);
  for (const original of [member, cause]) {
    expect("diff" in original).toBe(false);
    expect(original.actual).toBeInstanceOf(Set);
  }
});
