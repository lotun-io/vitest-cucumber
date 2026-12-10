import { DataTable, World } from "@cucumber/cucumber";
import {
  createRuntime,
  RuntimeError,
  type SupportCall,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { noAttachments } from "../../node/noAttachments.ts";
import { shownError } from "../shownError.ts";

const report =
  "(a bug in @lotun/vitest-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)";
const recorded = (line: number) =>
  `Error\n    at features/support/steps.ts:${String(line)}:1\n    at features/support/index.ts:2:1`;

/** What the runtime throws building `calls` (node mode's, with cucumber's API). */
const thrown = (calls: SupportCall[]) => {
  try {
    createRuntime({
      calls,
      environment: {
        "@cucumber": { World, DataTable, attachments: () => noAttachments },
      },
    });
  } catch (error) {
    return error;
  }
  throw new Error("built");
};

test("the user's mistake at a call: the prefix, the call's frames under the new message, its cause kept", () => {
  const error = thrown([
    {
      method: "Given",
      args: ["the {string story", () => {}],
      stack: recorded(7),
    },
  ]) as Error;
  const shown = shownError(error) as Error;
  expect(shown).not.toBe(error);
  expect(shown).not.toBeInstanceOf(AggregateError);
  expect(shown.message).toBe("[@lotun/vitest-cucumber] Given can't be defined");
  expect(shown.stack).toBe(
    [
      "Error: [@lotun/vitest-cucumber] Given can't be defined",
      "    at features/support/steps.ts:7:1",
      "    at features/support/index.ts:2:1",
    ].join("\n"),
  );
  expect(shown.cause).toBe(error.cause);
});

test("the user's mistake without a call's stack: no frames", () => {
  const shown = shownError(
    thrown([{ method: "Given", args: ["a step", 42] }]),
  ) as Error;
  expect(shown.stack).toBe("");
});

test("the user's mistake that's a list: the prefix on the top error only, the members the same objects", () => {
  const error = thrown([
    {
      method: "world",
      args: [() => ({})],
      convention: "@lotun",
      label: "defineSupport's world",
      stack: recorded(3),
    },
    {
      method: "setWorldConstructor",
      args: [
        class Cart {
          items = [];
        },
      ],
      stack: recorded(7),
    },
  ]) as AggregateError;
  const shown = shownError(error) as AggregateError;
  expect(shown).toBeInstanceOf(AggregateError);
  expect(shown.message).toBe(
    "[@lotun/vitest-cucumber] the World has two makers, keep one",
  );
  expect(shown.stack).toBe("");
  expect(shown.errors).toEqual(error.errors);
  expect(shown.errors[0]).toBe(error.errors[0]);
  expect(shown.errors.map(({ message }: Error) => message)).toEqual([
    "defineSupport's world",
    "setWorldConstructor",
  ]);
});

test("the runtime's bug: the plugin's error asking to report it, no frames, the runtime's error its cause as it is", () => {
  const bug = new RuntimeError("no test case for the scenario");
  const { message, stack } = bug;
  const shown = shownError(bug) as Error;
  expect(shown.message).toBe(
    `[@lotun/vitest-cucumber] an internal error ${report}`,
  );
  expect(shown.stack).toBe("");
  expect(shown.cause).toBe(bug);
  expect([bug.message, bug.stack]).toEqual([message, stack]);
});

test("anything else as it is: the user's own error, a value", () => {
  const user = new Error("the user's");
  expect(shownError(user)).toBe(user);
  expect(shownError("a value")).toBe("a value");
});
