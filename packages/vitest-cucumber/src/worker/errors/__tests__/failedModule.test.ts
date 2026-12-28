import { expect, test } from "vitest";
import type { PartData } from "../../../types/errorData.ts";
import { failedWith } from "../failedModule.ts";

const at = (line: number) => [
  { method: "", file: "/project/a.feature", line, column: 5 },
];

test("an error made again: its name, message, fields, stack and frames as main had them", () => {
  expect(
    failedWith({
      error: {
        name: "TypeError",
        message: "boom",
        stack: "TypeError: boom\n    at /project/a.feature:3:5",
        stacks: at(3),
        fields: { code: "E_X" },
      },
    }),
  ).toMatchObject({
    name: "TypeError",
    message: "boom",
    stack: "TypeError: boom\n    at /project/a.feature:3:5",
    stacks: at(3),
    code: "E_X",
  });
});

test("a list: thrown spread, its head with the list of its members, then each member with its frames", () => {
  const member = (line: number): PartData => ({
    error: {
      name: "Error",
      message: `line ${String(line)}`,
      stack: "",
      stacks: at(line),
      fields: {},
    },
  });
  const thrown = failedWith({
    error: {
      name: "AggregateError",
      message: "[@lotun/vitest-cucumber] a.feature can't be parsed",
      stack: "",
      stacks: [],
      fields: {},
      errors: [member(5), member(9)],
    },
  }) as AggregateError;
  expect(thrown).toBeInstanceOf(AggregateError);
  expect(thrown.errors).toMatchObject([
    {
      name: "AggregateError",
      message: "[@lotun/vitest-cucumber] a.feature can't be parsed",
      cause: {
        name: "2 errors",
        message: "\n  Error: line 5\n  Error: line 9",
      },
    },
    { message: "line 5", stacks: at(5) },
    { message: "line 9", stacks: at(9) },
  ]);
});

test("a cause: an error made again, a value as it is", () => {
  const thrown = failedWith({
    error: {
      name: "Error",
      message: "top",
      stack: "",
      stacks: [],
      fields: {},
      cause: { value: "Error: top [Circular]" },
    },
  });
  expect(thrown).toMatchObject({ cause: "Error: top [Circular]" });
});
