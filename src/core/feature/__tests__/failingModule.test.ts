import { expect, test } from "vitest";
import { ownModule } from "../../utils/ownModule.ts";
import { errorData, failingSuiteCode } from "../failingModule.ts";

const stack = [
  "Error: boom",
  "    at plan (/project/src/plan.ts:3:9)",
  "    at load (/project/node_modules/vite/dist/index.js:7:1)",
].join("\n");

test("an error: its name, message, fields, stack, its frames parsed with the project's filter", () => {
  const error = Object.assign(new TypeError("boom"), { stack, code: "E_X" });
  expect(
    errorData(error, (_error, frame) => !frame.file.includes("node_modules")),
  ).toEqual({
    error: {
      name: "TypeError",
      message: "boom",
      stack,
      stacks: [
        { method: "plan", file: "/project/src/plan.ts", line: 3, column: 9 },
      ],
      fields: { code: "E_X" },
    },
  });
});

test("an error's own frames (a place's position) kept as they are, the filter never asked", () => {
  const stacks = [
    { method: "", file: "/project/a.feature", line: 5, column: 5 },
  ];
  const error = Object.assign(new Error("at a line"), { stacks });
  expect(
    errorData(error, () => {
      throw new Error("asked");
    }),
  ).toMatchObject({ error: { stacks } });
});

test("its tree: a cause, an AggregateError's members, a value, a cycle its header as text", () => {
  const member = Object.assign(new Error("first"), { stack: "" });
  const list = Object.assign(new AggregateError([member, 42], "two"), {
    stack: "",
  });
  const error = Object.assign(new Error("top", { cause: list }), { stack: "" });
  member.cause = error;
  expect(errorData(error)).toEqual({
    error: expect.objectContaining({
      message: "top",
      cause: {
        error: expect.objectContaining({
          name: "AggregateError",
          message: "two",
          errors: [
            {
              error: expect.objectContaining({
                message: "first",
                cause: { value: "Error: top [Circular]" },
              }),
            },
            { value: 42 },
          ],
        }),
      },
    }),
  });
});

test("a value that isn't JSON's its text", () => {
  const error = Object.assign(new Error("x", { cause: 10n }), {
    stack: "",
    when: new Map([[1, 2]]),
  });
  expect(errorData(error)).toMatchObject({
    error: { cause: { value: "10n" }, fields: { when: "Map { 1 => 2 }" } },
  });
});

test("the failing module: the plugin's rebuilder by its path, the error's data, thrown in a suite's body", () => {
  const code = failingSuiteCode(
    Object.assign(new RangeError("too deep"), { stack: "" }),
  );
  expect(code.split("\n")).toEqual([
    `import { failedWith } from ${JSON.stringify(ownModule("worker/errors/failedModule"))};`,
    `import { describe } from "vitest";`,
    `describe("feature", () => {`,
    `  throw failedWith({"error":{"name":"RangeError","message":"too deep","stack":"","stacks":[],"fields":{}}});`,
    "});",
  ]);
});
