import {
  createRuntime,
  RuntimeError,
  type SupportCall,
} from "@lotun/cucumber-runtime";
import { expect, test } from "vitest";
import { pluginRuntimeOptions } from "../../platform/conventions.ts";
import { shownError } from "../shownError.ts";

const report =
  "(a bug in @lotun/vitest-cucumber, please report it at https://github.com/lotun-io/vitest-cucumber/issues)";
const recorded = (line: number) =>
  `Error\n    at features/support/steps.ts:${String(line)}:1\n    at features/support/index.ts:2:1`;

/** What the runtime throws building `calls`. */
const thrown = (calls: SupportCall[]) => {
  try {
    createRuntime({ calls, ...pluginRuntimeOptions(() => undefined) });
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
      convention: "@lotun/vitest-cucumber",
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
    thrown([
      {
        method: "Given",
        args: ["a step", 42],
        convention: "@lotun/vitest-cucumber",
      },
    ]),
  ) as Error;
  expect(shown.stack).toBe("");
});

test("the runtime's bug: the plugin's error asking to report it, no frames, the runtime's error its cause, a plain one", () => {
  const bug = new RuntimeError("no test case for the scenario", {
    kind: "internal",
  });
  const shown = shownError(bug) as Error;
  expect(shown.message).toBe(
    `[@lotun/vitest-cucumber] an internal error ${report}`,
  );
  expect(shown.stack).toBe("");
  const cause = shown.cause as Error;
  expect([cause.name, cause.message, cause.stack]).toEqual([
    "RuntimeError",
    bug.message,
    bug.stack,
  ]);
  // Vitest prints every own property but these (`name`, `stack`, `message`).
  expect(Object.getOwnPropertyNames(cause).sort()).toEqual([
    "message",
    "name",
    "stack",
  ]);
});

test("anything else as it is: the user's own error, a value", () => {
  const user = new Error("the user's");
  expect(shownError(user)).toBe(user);
  expect(shownError("a value")).toBe("a value");
});
